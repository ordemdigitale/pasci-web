"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ClipboardList, Download, Loader2, ShieldCheck } from "lucide-react";
import { fetchWithAuth } from "@/lib/auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface PhotoFiche {
  id: number;
  url: string;
  nom_fichier?: string | null;
  description?: string | null;
  ordre: number;
}

export interface Fiche {
  zone_crasc?: string | null;
  osc_nom?: string | null;
  date_fiche?: string | null;
  intitule_activite?: string | null;
  objectif_activite?: string | null;
  structure_organisatrice?: string | null;
  partenaires?: string | null;
  beneficiaires?: string | null;
  autorites_presentes?: string | null;
  date_activite?: string | null;
  heure_debut?: string | null;
  heure_fin?: string | null;
  duree_totale?: string | null;
  region?: string | null;
  departement?: string | null;
  sous_prefecture?: string | null;
  ville?: string | null;
  lieu_precis?: string | null;
  problemes_besoins?: string | null;
  deroulement?: string | null;
  resultats?: string | null;
  nb_participants?: number | null;
  nb_femmes?: number | null;
  nb_hommes?: number | null;
  nb_moins_35_ans?: number | null;
  nb_personnes_handicap?: number | null;
  nb_osc_representees?: number | null;
  titre_article?: string | null;
  mots_cles?: string | null;
  resume?: string | null;
  fiche_consentement_url?: string | null;
  agent_nom?: string | null;
  agent_fonction?: string | null;
  agent_zone_crasc?: string | null;
  agent_date_collecte?: string | null;
  agent_email?: string | null;
  agent_telephone?: string | null;
  source_verification?: string | null;
  attestation?: boolean;
  attestation_le?: string | null;
}

interface Reponse {
  fiche: Fiche | null;
  photos: PhotoFiche[];
}

function jour(valeur?: string | null) {
  if (!valeur) return "—";
  const d = new Date(valeur);
  return Number.isNaN(d.getTime()) ? valeur : d.toLocaleDateString("fr-FR");
}

function Ligne({ label, valeur }: { label: string; valeur?: string | number | null }) {
  const vide = valeur === null || valeur === undefined || valeur === "";
  return (
    <div className="py-2 border-b border-gray-100 last:border-0">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`text-sm whitespace-pre-line ${vide ? "text-gray-300" : "text-gray-800"}`}>
        {vide ? "Non renseigné" : valeur}
      </p>
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h3 className="text-sm font-bold text-[#2A591D] uppercase tracking-wide mb-2">{titre}</h3>
      <div className="bg-gray-50 rounded-lg px-4">{children}</div>
    </div>
  );
}

/**
 * Fiche de collecte (ANNEXE 1) remplie par l'OSC, en lecture seule : le point
 * focal CRASC la relit avant de valider ou de rejeter l'actualité.
 */
export default function FicheCollecte({ slug }: { slug: string }) {
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    let annule = false;
    fetchWithAuth(`${API_BASE_URL}/api/v1/news/${slug}/fiche`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!annule) setDonnees(data);
      })
      .catch(() => {
        if (!annule) setDonnees(null);
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, [slug]);

  if (chargement) {
    return (
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 flex items-center gap-2 text-gray-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Chargement de la fiche de collecte…
      </div>
    );
  }

  // Les actualités créées par l'admin n'ont pas de fiche : on n'affiche rien
  if (!donnees?.fiche) return null;

  const f = donnees.fiche;
  const photos = donnees.photos ?? [];

  return (
    <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100">
        <ClipboardList className="w-5 h-5 text-[#2A591D]" />
        <div>
          <h2 className="text-xl font-bold text-gray-900">Fiche de collecte</h2>
          <p className="text-xs text-gray-500">
            Remplie par {f.osc_nom || "l'OSC"} {f.zone_crasc ? `— zone CRASC ${f.zone_crasc}` : ""} le {jour(f.date_fiche)}
          </p>
        </div>
      </div>

      <Section titre="A — Identification de l'activité">
        <Ligne label="Intitulé de l'activité" valeur={f.intitule_activite} />
        <Ligne label="Objectif" valeur={f.objectif_activite} />
        <Ligne label="Structure organisatrice" valeur={f.structure_organisatrice} />
        <Ligne label="Partenaires" valeur={f.partenaires} />
        <Ligne label="Bénéficiaires" valeur={f.beneficiaires} />
        <Ligne label="Autorités présentes" valeur={f.autorites_presentes} />
        <Ligne
          label="Date et horaires"
          valeur={`${jour(f.date_activite)}${f.heure_debut ? ` — de ${f.heure_debut}` : ""}${f.heure_fin ? ` à ${f.heure_fin}` : ""}${f.duree_totale ? ` (${f.duree_totale})` : ""}`}
        />
        <Ligne
          label="Lieu"
          valeur={[f.lieu_precis, f.ville, f.sous_prefecture, f.departement, f.region].filter(Boolean).join(", ")}
        />
        <Ligne label="Problèmes ou besoins justifiant l'activité" valeur={f.problemes_besoins} />
        <Ligne label="Déroulement" valeur={f.deroulement} />
        <Ligne label="Réalisations et changements constatés" valeur={f.resultats} />
      </Section>

      <Section titre="B — Données quantitatives">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6">
          <Ligne label="Participants" valeur={f.nb_participants} />
          <Ligne label="Femmes" valeur={f.nb_femmes} />
          <Ligne label="Hommes" valeur={f.nb_hommes} />
          <Ligne label="Moins de 35 ans" valeur={f.nb_moins_35_ans} />
          <Ligne label="Personnes handicapées" valeur={f.nb_personnes_handicap} />
          <Ligne label="OSC représentées" valeur={f.nb_osc_representees} />
        </div>
      </Section>

      <Section titre="C — Propositions éditoriales">
        <Ligne label="Titre proposé" valeur={f.titre_article} />
        <Ligne label="Mots-clés" valeur={f.mots_cles} />
        <Ligne label="Résumé / accroche" valeur={f.resume} />
      </Section>

      <div className="mb-6">
        <h3 className="text-sm font-bold text-[#2A591D] uppercase tracking-wide mb-2">
          D — Photos ({photos.length})
        </h3>
        {photos.length === 0 ? (
          <p className="text-sm text-gray-400">Aucune photo jointe.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((photo) => (
              <figure key={photo.id} className="border border-gray-200 rounded-lg overflow-hidden">
                <a href={photo.url} target="_blank" rel="noreferrer">
                  <Image
                    src={photo.url}
                    alt={photo.description || photo.nom_fichier || "Photo de l'activité"}
                    width={400}
                    height={300}
                    unoptimized
                    className="w-full h-32 object-cover"
                  />
                </a>
                <figcaption className="p-2">
                  <p className="text-xs font-semibold text-gray-600 truncate">{photo.nom_fichier}</p>
                  {photo.description && <p className="text-xs text-gray-500">{photo.description}</p>}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {f.fiche_consentement_url && (
          <a
            href={f.fiche_consentement_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 mt-3 text-sm font-semibold text-[#2A591D] hover:underline"
          >
            <Download className="w-4 h-4" /> Fiche de consentement signée
          </a>
        )}
      </div>

      <Section titre="E — Déclaration de l'agent collecteur">
        <Ligne label="Nom et prénoms" valeur={f.agent_nom} />
        <Ligne label="Fonction" valeur={f.agent_fonction} />
        <Ligne label="Zone CRASC" valeur={f.agent_zone_crasc} />
        <Ligne label="Date de collecte" valeur={jour(f.agent_date_collecte)} />
        <Ligne label="Adresse mail" valeur={f.agent_email} />
        <Ligne label="Contact téléphonique" valeur={f.agent_telephone} />
        <Ligne label="Source de vérification" valeur={f.source_verification} />
      </Section>

      {f.attestation && (
        <p className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          <ShieldCheck className="w-4 h-4" />
          Exactitude des informations et détention des consentements attestées
          {f.attestation_le ? ` le ${new Date(f.attestation_le).toLocaleString("fr-FR")}` : ""}.
        </p>
      )}
    </div>
  );
}
