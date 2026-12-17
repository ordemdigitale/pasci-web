"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Newspaper, Send, Loader2, CheckCircle, Clock, XCircle, ImageIcon,
  ArrowLeft, ArrowRight, Trash2, Download, AlertCircle, FileText,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchWithAuth, getStoredUser } from "@/lib/auth";
import type { IUser } from "@/types/api.types";
import { messageErreurApi } from "@/lib/erreurs-api";
import { useRegions } from "@/lib/osc-referentiels";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/** Modèle de fiche de consentement : le lien n'apparaît que si le fichier est en ligne. */
const MODELE_CONSENTEMENT = "/documents/fiche-consentement-pdoc.pdf";
const PHOTOS_MINIMUM = 5;
const BROUILLON_CLE = "pdoc-fiche-actualite";
const RESUME_MAX = 300;

interface MaNews {
  id: number;
  title: string;
  slug: string;
  created_at: string;
  statut_publication: string;
  est_archivee?: boolean;
}

interface MonOsc {
  name?: string;
  region_nom?: string | null;
  ville?: string | null;
  departement?: string | null;
  sous_prefecture?: string | null;
  crasc?: { name?: string } | null;
}

const ETATS: Record<string, { libelle: string; classe: string; icone: React.ReactNode }> = {
  en_attente: { libelle: "En attente de validation", classe: "bg-amber-100 text-amber-700", icone: <Clock className="w-3.5 h-3.5" /> },
  publie: { libelle: "Publiée", classe: "bg-green-100 text-green-700", icone: <CheckCircle className="w-3.5 h-3.5" /> },
  rejete: { libelle: "Refusée", classe: "bg-red-100 text-red-700", icone: <XCircle className="w-3.5 h-3.5" /> },
};

/** Désactivation automatique proposée à 3 mois, comme dans l'admin. */
function dansTroisMois() {
  const d = new Date();
  d.setMonth(d.getMonth() + 3);
  return d.toISOString().slice(0, 10);
}

function aujourdhui() {
  return new Date().toISOString().slice(0, 10);
}

type Fiche = {
  zone_crasc: string;
  date_fiche: string;
  // A1 — QUOI
  intitule_activite: string;
  objectif_activite: string;
  // A2 — QUI
  structure_organisatrice: string;
  partenaires: string;
  beneficiaires: string;
  autorites_presentes: string;
  // A3 — QUAND
  date_activite: string;
  heure_debut: string;
  heure_fin: string;
  // A4 — OÙ
  region: string;
  departement: string;
  sous_prefecture: string;
  ville: string;
  lieu_precis: string;
  // A5/A6/A7
  problemes_besoins: string;
  deroulement: string;
  resultats: string;
  // B
  nb_participants: string;
  nb_femmes: string;
  nb_hommes: string;
  nb_moins_35_ans: string;
  nb_personnes_handicap: string;
  nb_osc_representees: string;
  // C
  titre_article: string;
  mots_cles: string;
  resume: string;
  // E
  agent_nom: string;
  agent_fonction: string;
  agent_zone_crasc: string;
  agent_date_collecte: string;
  agent_email: string;
  agent_telephone: string;
  source_verification: string;
  // Publication
  date_expiration: string;
};

const FICHE_VIDE: Fiche = {
  zone_crasc: "", date_fiche: "",
  intitule_activite: "", objectif_activite: "",
  structure_organisatrice: "", partenaires: "", beneficiaires: "", autorites_presentes: "",
  date_activite: "", heure_debut: "", heure_fin: "",
  region: "", departement: "", sous_prefecture: "", ville: "", lieu_precis: "",
  problemes_besoins: "", deroulement: "", resultats: "",
  nb_participants: "", nb_femmes: "", nb_hommes: "", nb_moins_35_ans: "",
  nb_personnes_handicap: "", nb_osc_representees: "",
  titre_article: "", mots_cles: "", resume: "",
  agent_nom: "", agent_fonction: "", agent_zone_crasc: "", agent_date_collecte: "",
  agent_email: "", agent_telephone: "", source_verification: "",
  date_expiration: "",
};

const ETAPES = [
  { numero: 1, code: "A", titre: "Identification de l'activité" },
  { numero: 2, code: "B", titre: "Données quantitatives" },
  { numero: 3, code: "C", titre: "Propositions éditoriales" },
  { numero: 4, code: "D", titre: "Photos et consentement" },
  { numero: 5, code: "E", titre: "Déclaration de l'agent" },
];

/** Champs bloquants par étape : ce sont les motifs de rejet de la fiche de collecte. */
const REQUIS: Record<number, [keyof Fiche, string][]> = {
  1: [
    ["intitule_activite", "l'intitulé de l'activité"],
    ["objectif_activite", "l'objectif de l'activité"],
    ["structure_organisatrice", "la structure organisatrice"],
    ["date_activite", "la date de l'activité"],
    ["region", "la région"],
    ["ville", "la ville"],
    ["problemes_besoins", "les problèmes ou besoins justifiant l'activité"],
    ["deroulement", "le déroulement de l'activité"],
    ["resultats", "les résultats constatés"],
  ],
  2: [],
  3: [
    ["titre_article", "le titre de l'article"],
    ["mots_cles", "les mots-clés"],
    ["resume", "le résumé / accroche"],
  ],
  4: [],
  5: [
    ["agent_nom", "le nom et prénoms de l'agent"],
    ["source_verification", "la source de vérification"],
  ],
};

type PhotoLigne = {
  fichier: File;
  apercu: string;
  description: string;
  paysage: boolean;
  dimensions: string;
};

const CHAMP = "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#E05017] focus:border-transparent";

function Champ({ label, obligatoire, aide, children }: {
  label: string; obligatoire?: boolean; aide?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        {label} {obligatoire && <span className="text-[#E05017]">*</span>}
      </label>
      {children}
      {aide && <p className="text-xs text-gray-500 mt-1">{aide}</p>}
    </div>
  );
}

function SousTitre({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-sm font-bold text-[#2a591d] uppercase tracking-wide border-b border-gray-200 pb-2">
      {children}
    </h3>
  );
}

/** Durée affichée à partir des heures saisies, comme dans la fiche papier. */
function dureeCalculee(debut: string, fin: string): string {
  if (!debut || !fin) return "—";
  const [dh, dm] = debut.split(":").map(Number);
  const [fh, fm] = fin.split(":").map(Number);
  if ([dh, dm, fh, fm].some((n) => Number.isNaN(n))) return "—";
  const minutes = fh * 60 + fm - (dh * 60 + dm);
  if (minutes <= 0) return "—";
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  if (heures && reste) return `${heures} h ${String(reste).padStart(2, "0")}`;
  return heures ? `${heures} h` : `${reste} min`;
}

function compterMotsCles(valeur: string): number {
  return valeur.replace(/;/g, ",").split(",").map((m) => m.trim()).filter(Boolean).length;
}

export default function PublierMonActualitePage() {
  const { user: userContexte, loading } = useAuth();
  const pathname = usePathname();
  const regions = useRegions();
  // Le compte réellement connecté (celui dont le jeton part vers l'API) : la
  // page de connexion ne met pas toujours à jour le contexte avant la redirection
  const [user, setUser] = useState<IUser | null>(null);
  useEffect(() => {
    setUser(getStoredUser() ?? userContexte ?? null);
  }, [userContexte]);

  const [etape, setEtape] = useState(1);
  const [fiche, setFiche] = useState<Fiche>(FICHE_VIDE);
  const [photos, setPhotos] = useState<PhotoLigne[]>([]);
  const [consentement, setConsentement] = useState<File | null>(null);
  const [attestation, setAttestation] = useState(false);
  const [modeleDisponible, setModeleDisponible] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState(false);
  const [mesActualites, setMesActualites] = useState<MaNews[]>([]);
  const brouillonCharge = useRef(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const setChamp = useCallback(<C extends keyof Fiche>(champ: C, valeur: Fiche[C]) => {
    setFiche((f) => ({ ...f, [champ]: valeur }));
  }, []);

  // ——— Brouillon : la fiche est longue, on ne la perd pas sur un rafraîchissement ———
  useEffect(() => {
    try {
      const brut = localStorage.getItem(BROUILLON_CLE);
      if (brut) setFiche((f) => ({ ...f, ...JSON.parse(brut) }));
    } catch {
      /* brouillon illisible : on repart d'une fiche vide */
    }
    brouillonCharge.current = true;
  }, []);

  useEffect(() => {
    if (!brouillonCharge.current) return;
    try {
      localStorage.setItem(BROUILLON_CLE, JSON.stringify(fiche));
    } catch {
      /* quota dépassé : le brouillon est un confort, pas une obligation */
    }
  }, [fiche]);

  // ——— Pré-remplissage depuis le compte et l'OSC ———
  useEffect(() => {
    if (!user?.osc_id) return;
    fetchWithAuth(`${API_BASE_URL}/api/v1/crasc/osc/me`)
      .then((r) => (r.ok ? r.json() : null))
      .then((osc: MonOsc | null) => {
        if (!osc) return;
        setFiche((f) => ({
          ...f,
          zone_crasc: f.zone_crasc || osc.crasc?.name || "",
          agent_zone_crasc: f.agent_zone_crasc || osc.crasc?.name || "",
          structure_organisatrice: f.structure_organisatrice || osc.name || "",
          region: f.region || osc.region_nom || "",
          departement: f.departement || osc.departement || "",
          sous_prefecture: f.sous_prefecture || osc.sous_prefecture || "",
          ville: f.ville || osc.ville || "",
        }));
      })
      .catch(() => {
        /* pré-remplissage facultatif */
      });
  }, [user?.osc_id]);

  useEffect(() => {
    setFiche((f) => ({
      ...f,
      date_fiche: f.date_fiche || aujourdhui(),
      agent_date_collecte: f.agent_date_collecte || aujourdhui(),
      date_expiration: f.date_expiration || dansTroisMois(),
      agent_nom: f.agent_nom || [user?.first_name, user?.last_name].filter(Boolean).join(" "),
      agent_email: f.agent_email || user?.email || "",
    }));
  }, [user?.first_name, user?.last_name, user?.email]);

  // Le lien « Télécharger la fiche de consentement » n'est affiché que si le modèle existe
  useEffect(() => {
    fetch(MODELE_CONSENTEMENT, { method: "HEAD" })
      .then((r) => setModeleDisponible(r.ok))
      .catch(() => setModeleDisponible(false));
  }, []);

  const chargerMesActualites = useCallback(() => {
    fetchWithAuth(`${API_BASE_URL}/api/v1/news/mon-osc`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setMesActualites(Array.isArray(data) ? data : []))
      .catch(() => setMesActualites([]));
  }, []);

  useEffect(() => {
    if (user?.osc_id) chargerMesActualites();
  }, [user?.osc_id, chargerMesActualites]);

  // Les aperçus sont des URL d'objet : à libérer quand la page est quittée
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.apercu)), [photos]);

  const photosNonPaysage = useMemo(() => photos.filter((p) => !p.paysage), [photos]);
  const nbMotsCles = compterMotsCles(fiche.mots_cles);

  async function ajouterPhotos(fichiers: FileList | null) {
    if (!fichiers?.length) return;
    setErreur(null);
    const lignes = await Promise.all(
      Array.from(fichiers).map(
        (fichier) =>
          new Promise<PhotoLigne>((resolve) => {
            const apercu = URL.createObjectURL(fichier);
            const img = new window.Image();
            img.onload = () =>
              resolve({
                fichier,
                apercu,
                description: "",
                paysage: img.width > img.height,
                dimensions: `${img.width}×${img.height}`,
              });
            img.onerror = () => resolve({ fichier, apercu, description: "", paysage: false, dimensions: "?" });
            img.src = apercu;
          })
      )
    );
    setPhotos((actuelles) => [...actuelles, ...lignes]);
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  function retirerPhoto(index: number) {
    setPhotos((actuelles) => {
      const photo = actuelles[index];
      if (photo) URL.revokeObjectURL(photo.apercu);
      return actuelles.filter((_, i) => i !== index);
    });
  }

  /** Renvoie le message bloquant de l'étape, ou null si elle est complète. */
  function erreurEtape(numero: number): string | null {
    const manquants = (REQUIS[numero] ?? []).filter(([champ]) => !fiche[champ].trim());
    if (manquants.length > 0) {
      return `Renseignez ${manquants.map(([, libelle]) => libelle).join(", ")}.`;
    }
    if (numero === 3 && (nbMotsCles < 3 || nbMotsCles > 5)) {
      return `Indiquez entre 3 et 5 mots-clés séparés par des virgules (${nbMotsCles} saisi(s)).`;
    }
    if (numero === 4) {
      if (photos.length < PHOTOS_MINIMUM) {
        return `${PHOTOS_MINIMUM} photos minimum sont demandées (${photos.length} ajoutée(s)).`;
      }
      if (photosNonPaysage.length > 0) {
        return `Format paysage obligatoire : ${photosNonPaysage.map((p) => p.fichier.name).join(", ")}.`;
      }
      if (!consentement) {
        return "Joignez la fiche de consentement signée.";
      }
    }
    if (numero === 5 && !attestation) {
      return "Cochez l'attestation pour envoyer la fiche.";
    }
    return null;
  }

  function suivant() {
    const probleme = erreurEtape(etape);
    if (probleme) {
      setErreur(probleme);
      return;
    }
    setErreur(null);
    setEtape((e) => Math.min(e + 1, ETAPES.length));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function precedent() {
    setErreur(null);
    setEtape((e) => Math.max(e - 1, 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setSucces(false);
    // Une étape précédente peut avoir été vidée après coup : on revalide tout
    for (const { numero } of ETAPES) {
      const probleme = erreurEtape(numero);
      if (probleme) {
        setEtape(numero);
        setErreur(probleme);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    setEnvoi(true);
    try {
      const fd = new FormData();
      (Object.keys(fiche) as (keyof Fiche)[]).forEach((champ) => fd.append(champ, fiche[champ].trim()));
      fd.append("attestation", "true");
      photos.forEach((photo) => {
        fd.append("photos", photo.fichier);
        fd.append("photo_descriptions", photo.description.trim());
      });
      if (consentement) fd.append("fiche_consentement", consentement);

      const res = await fetchWithAuth(`${API_BASE_URL}/api/v1/news/mon-osc`, { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(messageErreurApi(data.detail) || "La publication a échoué.");
      }
      setSucces(true);
      setFiche(FICHE_VIDE);
      photos.forEach((p) => URL.revokeObjectURL(p.apercu));
      setPhotos([]);
      setConsentement(null);
      setAttestation(false);
      setEtape(1);
      localStorage.removeItem(BROUILLON_CLE);
      chargerMesActualites();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "La publication a échoué.");
    } finally {
      setEnvoi(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#E05017]" />
      </div>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-4 py-10 font-poppins">
      <h1 className="text-3xl font-bold text-[#2a591d] flex items-center gap-3 mb-2">
        <Newspaper className="w-8 h-8 text-[#E05017]" /> Publier mon actualité
      </h1>
      <p className="text-gray-600 mb-8">
        Remplissez la fiche de collecte des données pour les actualités de la PdoC à l&apos;issue de votre activité.
        Elle est relue par votre CRASC, puis publiée sur la PdoC et sur le profil de votre OSC.
      </p>

      {!user ? (
        <div className="bg-[#f0f9ff] border border-blue-100 rounded-xl p-6 text-center">
          <p className="text-gray-700 mb-4">Connectez-vous avec le compte de votre OSC pour publier une actualité.</p>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(pathname)}`}
            className="inline-block px-6 py-2 bg-[#E05017] text-white rounded-full text-sm font-semibold hover:bg-[#C54415]"
          >
            Se connecter
          </Link>
        </div>
      ) : !user.osc_id ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-amber-800">
          Votre compte n&apos;est rattaché à aucune OSC. Seules les OSC membres de la PdoC peuvent publier leurs actualités.
        </div>
      ) : (
        <>
          {succes && (
            <p className="flex items-center gap-2 p-3 mb-6 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm">
              <CheckCircle className="w-4 h-4" /> Fiche envoyée : l&apos;actualité sera publiée après validation par votre CRASC.
            </p>
          )}

          {/* Fil des étapes */}
          <ol className="flex flex-wrap gap-2 mb-6">
            {ETAPES.map((e) => {
              const active = e.numero === etape;
              const passee = e.numero < etape;
              return (
                <li key={e.numero} className="flex-1 min-w-[140px]">
                  <button
                    type="button"
                    onClick={() => { setErreur(null); setEtape(e.numero); }}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-semibold transition-all
                      ${active ? "bg-[#2a591d] text-white border-[#2a591d]"
                        : passee ? "bg-[#2a591d]/10 text-[#2a591d] border-[#2a591d]/30"
                        : "bg-white text-gray-500 border-gray-200 hover:border-gray-300"}`}
                  >
                    <span className="block opacity-70">Section {e.code}</span>
                    {e.titre}
                  </button>
                </li>
              );
            })}
          </ol>

          <form onSubmit={envoyer} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-6">
            {erreur && (
              <p className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /> {erreur}
              </p>
            )}

            {/* ——— Section A ——— */}
            {etape === 1 && (
              <div className="space-y-6">
                <div className="grid sm:grid-cols-3 gap-4 p-4 bg-[#2a591d]/5 rounded-lg">
                  <Champ label="Zone CRASC">
                    <input value={fiche.zone_crasc} onChange={(e) => setChamp("zone_crasc", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="OSC">
                    <input value={fiche.structure_organisatrice} readOnly className={`${CHAMP} bg-gray-100`} />
                  </Champ>
                  <Champ label="Date de la fiche">
                    <input type="date" value={fiche.date_fiche} onChange={(e) => setChamp("date_fiche", e.target.value)} className={CHAMP} />
                  </Champ>
                </div>

                <SousTitre>1. Quoi ? — L&apos;activité et son objectif</SousTitre>
                <Champ label="Intitulé de l'activité" obligatoire>
                  <input value={fiche.intitule_activite} onChange={(e) => setChamp("intitule_activite", e.target.value)} className={CHAMP} maxLength={255} />
                </Champ>
                <Champ label="Objectif de l'activité" obligatoire>
                  <textarea value={fiche.objectif_activite} onChange={(e) => setChamp("objectif_activite", e.target.value)} rows={3} className={CHAMP} />
                </Champ>

                <SousTitre>2. Qui ? — Les acteurs de l&apos;activité</SousTitre>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Champ label="Structure organisatrice" obligatoire>
                    <input value={fiche.structure_organisatrice} onChange={(e) => setChamp("structure_organisatrice", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Partenaires">
                    <input value={fiche.partenaires} onChange={(e) => setChamp("partenaires", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Bénéficiaires">
                    <input value={fiche.beneficiaires} onChange={(e) => setChamp("beneficiaires", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Autorités présentes" aide="Préfectorale, administrative, coutumière, religieuse, autre.">
                    <input value={fiche.autorites_presentes} onChange={(e) => setChamp("autorites_presentes", e.target.value)} className={CHAMP} />
                  </Champ>
                </div>

                <SousTitre>3. Quand ? — La temporalité</SousTitre>
                <div className="grid sm:grid-cols-4 gap-4">
                  <Champ label="Date de l'activité" obligatoire>
                    <input type="date" value={fiche.date_activite} onChange={(e) => setChamp("date_activite", e.target.value)} className={CHAMP} max={aujourdhui()} />
                  </Champ>
                  <Champ label="Heure de début">
                    <input type="time" value={fiche.heure_debut} onChange={(e) => setChamp("heure_debut", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Heure de fin">
                    <input type="time" value={fiche.heure_fin} onChange={(e) => setChamp("heure_fin", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Durée totale" aide="Calculée automatiquement.">
                    <p className={`${CHAMP} bg-gray-100 text-gray-700`}>{dureeCalculee(fiche.heure_debut, fiche.heure_fin)}</p>
                  </Champ>
                </div>

                <SousTitre>4. Où ? — La localité</SousTitre>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Champ label="Région" obligatoire>
                    <select value={fiche.region} onChange={(e) => setChamp("region", e.target.value)} className={CHAMP}>
                      <option value="">Sélectionner une région</option>
                      {regions.some((r) => r.value === fiche.region) || !fiche.region ? null : (
                        <option value={fiche.region}>{fiche.region}</option>
                      )}
                      {regions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </Champ>
                  <Champ label="Département">
                    <input value={fiche.departement} onChange={(e) => setChamp("departement", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Sous-préfecture">
                    <input value={fiche.sous_prefecture} onChange={(e) => setChamp("sous_prefecture", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Ville" obligatoire>
                    <input value={fiche.ville} onChange={(e) => setChamp("ville", e.target.value)} className={CHAMP} />
                  </Champ>
                  <div className="sm:col-span-2">
                    <Champ label="Lieu précis" aide="Ex : foyer des jeunes, place publique, siège de l'OSC…">
                      <input value={fiche.lieu_precis} onChange={(e) => setChamp("lieu_precis", e.target.value)} className={CHAMP} />
                    </Champ>
                  </div>
                </div>

                <SousTitre>5, 6 et 7. Pourquoi ? Comment ? Quels résultats ?</SousTitre>
                <Champ label="Problèmes ou besoins justifiant l'activité" obligatoire>
                  <textarea value={fiche.problemes_besoins} onChange={(e) => setChamp("problemes_besoins", e.target.value)} rows={3} className={CHAMP} />
                </Champ>
                <Champ label="Déroulement concret de l'activité" obligatoire aide="Les différentes étapes, les moments forts.">
                  <textarea value={fiche.deroulement} onChange={(e) => setChamp("deroulement", e.target.value)} rows={4} className={CHAMP} />
                </Champ>
                <Champ label="Réalisations et changements constatés" obligatoire>
                  <textarea value={fiche.resultats} onChange={(e) => setChamp("resultats", e.target.value)} rows={4} className={CHAMP} />
                </Champ>
              </div>
            )}

            {/* ——— Section B ——— */}
            {etape === 2 && (
              <div className="space-y-6">
                <SousTitre>Effectifs observés lors de l&apos;activité</SousTitre>
                <p className="text-sm text-gray-500">
                  À renseigner à partir de la liste de présence. Ces champs sont facultatifs, mais ils nourrissent
                  les statistiques de la PdoC.
                </p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {([
                    ["nb_participants", "Nombre total de participants"],
                    ["nb_femmes", "Femmes"],
                    ["nb_hommes", "Hommes"],
                    ["nb_moins_35_ans", "Moins de 35 ans"],
                    ["nb_personnes_handicap", "Personnes vivant avec un handicap"],
                    ["nb_osc_representees", "OSC représentées"],
                  ] as [keyof Fiche, string][]).map(([champ, label]) => (
                    <Champ key={champ} label={label}>
                      <input
                        type="number"
                        min={0}
                        value={fiche[champ]}
                        onChange={(e) => setChamp(champ, e.target.value)}
                        className={CHAMP}
                      />
                    </Champ>
                  ))}
                </div>
              </div>
            )}

            {/* ——— Section C ——— */}
            {etape === 3 && (
              <div className="space-y-6">
                <SousTitre>Propositions éditoriales</SousTitre>
                <p className="text-sm text-gray-500">
                  Le titre et le résumé servent de base à l&apos;article. Le point focal de votre CRASC peut les
                  réécrire avant publication.
                </p>
                <Champ label="Titre possible de l'article" obligatoire>
                  <input value={fiche.titre_article} onChange={(e) => setChamp("titre_article", e.target.value)} className={CHAMP} maxLength={200} />
                </Champ>
                <Champ
                  label="Mots-clés suggérés (3 à 5)"
                  obligatoire
                  aide={`Séparés par des virgules — ${nbMotsCles} saisi(s).`}
                >
                  <input value={fiche.mots_cles} onChange={(e) => setChamp("mots_cles", e.target.value)} className={CHAMP} placeholder="Ex : santé, jeunesse, sensibilisation" />
                </Champ>
                <Champ
                  label="Résumé / accroche"
                  obligatoire
                  aide={`3 lignes maximum — ${fiche.resume.length}/${RESUME_MAX} caractères.`}
                >
                  <textarea value={fiche.resume} onChange={(e) => setChamp("resume", e.target.value)} rows={3} maxLength={RESUME_MAX} className={CHAMP} />
                </Champ>
              </div>
            )}

            {/* ——— Section D ——— */}
            {etape === 4 && (
              <div className="space-y-6">
                <SousTitre>Consignes pour les photographies</SousTitre>
                <ul className="text-sm text-gray-600 space-y-1 bg-[#2a591d]/5 rounded-lg p-4 list-disc list-inside">
                  <li><strong>{PHOTOS_MINIMUM} photos minimum</strong> de très bonne qualité, en lien direct avec l&apos;activité.</li>
                  <li>Format <strong>paysage obligatoire</strong> — vérifié automatiquement à l&apos;ajout.</li>
                  <li>Privilégier les photos de groupe incluant vos supports de communication (affiches, kakémonos, logo…).</li>
                  <li>Les selfies ne sont pas acceptés.</li>
                  <li>Les fichiers sont renommés automatiquement [Nom OSC]_[Date]_[Numéro].</li>
                  <li>Vérifiez que les personnes photographiées ont signé la fiche de consentement.</li>
                </ul>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    <ImageIcon className="inline w-4 h-4 mr-1" /> Photos de l&apos;activité <span className="text-[#E05017]">*</span>
                  </label>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => ajouterPhotos(e.target.files)}
                    className="w-full text-sm text-gray-600"
                  />
                  <p className={`text-xs mt-1 ${photos.length >= PHOTOS_MINIMUM ? "text-green-700" : "text-gray-500"}`}>
                    {photos.length} photo(s) ajoutée(s) — {PHOTOS_MINIMUM} minimum.
                  </p>
                </div>

                {photos.length > 0 && (
                  <ul className="space-y-3">
                    {photos.map((photo, index) => (
                      <li key={`${photo.fichier.name}-${index}`} className={`flex gap-3 p-3 rounded-lg border ${photo.paysage ? "border-gray-200" : "border-red-300 bg-red-50"}`}>
                        <Image
                          src={photo.apercu}
                          alt={photo.fichier.name}
                          width={112}
                          height={84}
                          unoptimized
                          className="w-28 h-21 object-cover rounded flex-shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-700 truncate">N° {index + 1} — {photo.fichier.name}</p>
                          <p className={`text-xs mb-2 ${photo.paysage ? "text-gray-400" : "text-red-600 font-semibold"}`}>
                            {photo.dimensions} {photo.paysage ? "(paysage)" : "— format portrait refusé"}
                          </p>
                          <input
                            value={photo.description}
                            onChange={(e) => setPhotos((actuelles) => actuelles.map((p, i) => i === index ? { ...p, description: e.target.value } : p))}
                            placeholder="Description de la photo"
                            className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
                          />
                        </div>
                        <button type="button" onClick={() => retirerPhoto(index)} aria-label={`Retirer la photo ${index + 1}`} className="self-start p-2 text-gray-400 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <SousTitre>Fiche de consentement</SousTitre>
                {modeleDisponible && (
                  <a href={MODELE_CONSENTEMENT} download className="inline-flex items-center gap-2 text-sm font-semibold text-[#2a591d] hover:underline">
                    <Download className="w-4 h-4" /> Télécharger le modèle de fiche de consentement
                  </a>
                )}
                <Champ
                  label="Fiche de consentement signée"
                  obligatoire
                  aide="PDF, Word ou photo du document signé — 10 Mo maximum. Son absence est un motif de rejet de l'article."
                >
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp"
                    onChange={(e) => setConsentement(e.target.files?.[0] ?? null)}
                    className="w-full text-sm text-gray-600"
                  />
                </Champ>
                {consentement && (
                  <p className="flex items-center gap-2 text-sm text-gray-600">
                    <FileText className="w-4 h-4 text-[#2a591d]" /> {consentement.name}
                  </p>
                )}
              </div>
            )}

            {/* ——— Section E ——— */}
            {etape === 5 && (
              <div className="space-y-6">
                <SousTitre>Déclaration de l&apos;agent collecteur</SousTitre>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Champ label="Nom et prénoms de l'agent" obligatoire>
                    <input value={fiche.agent_nom} onChange={(e) => setChamp("agent_nom", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Fonction">
                    <input value={fiche.agent_fonction} onChange={(e) => setChamp("agent_fonction", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Zone CRASC">
                    <input value={fiche.agent_zone_crasc} onChange={(e) => setChamp("agent_zone_crasc", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Date de collecte">
                    <input type="date" value={fiche.agent_date_collecte} onChange={(e) => setChamp("agent_date_collecte", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Adresse mail">
                    <input type="email" value={fiche.agent_email} onChange={(e) => setChamp("agent_email", e.target.value)} className={CHAMP} />
                  </Champ>
                  <Champ label="Contact téléphonique">
                    <input value={fiche.agent_telephone} onChange={(e) => setChamp("agent_telephone", e.target.value)} className={CHAMP} />
                  </Champ>
                </div>
                <Champ
                  label="Source de vérification"
                  obligatoire
                  aide="Nom, prénoms et contact de la personne permettant de vérifier l'information. Son absence est un motif de rejet."
                >
                  <input value={fiche.source_verification} onChange={(e) => setChamp("source_verification", e.target.value)} className={CHAMP} />
                </Champ>

                <Champ label="Retirer l'actualité du site le" aide="Ensuite, elle reste dans les archives de votre OSC.">
                  <input type="date" value={fiche.date_expiration} onChange={(e) => setChamp("date_expiration", e.target.value)} className={CHAMP} />
                </Champ>

                <label className="flex items-start gap-3 p-4 bg-[#2a591d]/5 rounded-lg cursor-pointer">
                  <input type="checkbox" checked={attestation} onChange={(e) => setAttestation(e.target.checked)} className="mt-1 accent-[#2a591d]" />
                  <span className="text-sm text-gray-700">
                    Je certifie l&apos;exactitude des informations de cette fiche et je détiens les fiches de
                    consentement signées des personnes identifiables sur les photographies. Cette attestation vaut
                    signature et est horodatée au nom de mon compte.
                  </span>
                </label>

                <p className="text-xs text-gray-500">
                  L&apos;article peut être rejeté pour les motifs suivants : absence de fiche de consentement, article à
                  caractère politique, données sensibles, données incohérentes, absence de source de vérification.
                </p>
              </div>
            )}

            {/* ——— Navigation ——— */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={precedent}
                disabled={etape === 1}
                className="flex items-center gap-2 px-5 py-2.5 border border-gray-300 rounded-full text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" /> Précédent
              </button>
              <span className="text-xs text-gray-400">Étape {etape} sur {ETAPES.length}</span>
              {etape < ETAPES.length ? (
                <button
                  type="button"
                  onClick={suivant}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#2a591d] text-white rounded-full text-sm font-semibold hover:bg-[#214716]"
                >
                  Suivant <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={envoi}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#E05017] text-white rounded-full font-semibold hover:bg-[#C54415] disabled:opacity-50"
                >
                  {envoi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {envoi ? "Envoi…" : "Envoyer la fiche"}
                </button>
              )}
            </div>
          </form>

          {mesActualites.length > 0 && (
            <div className="mt-10">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Mes actualités</h2>
              <ul className="space-y-3">
                {mesActualites.map((n) => {
                  const etat = ETATS[n.statut_publication] ?? ETATS.en_attente;
                  return (
                    <li key={n.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        {n.statut_publication === "publie" ? (
                          <Link href={`/actualites/${n.slug}`} className="font-semibold text-gray-900 hover:text-[#E05017]">{n.title}</Link>
                        ) : (
                          <p className="font-semibold text-gray-900">{n.title}</p>
                        )}
                        <p className="text-xs text-gray-400">{new Date(n.created_at).toLocaleDateString("fr-FR")}</p>
                      </div>
                      <span className={`flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${etat.classe}`}>
                        {etat.icone} {n.est_archivee && n.statut_publication === "publie" ? "Archivée" : etat.libelle}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
