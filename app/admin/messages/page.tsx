"use client";

import { useState, useEffect, useCallback } from "react";
import { Send, Users, Loader2, CheckCircle, AlertTriangle, History, RefreshCw, Paperclip } from "lucide-react";
import { fetchWithAuth } from "@/lib/auth";
import { useAuth } from "@/contexts/AuthContext";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface OptionCritere {
  valeur: string;
  libelle: string;
  nombre?: number | null;
}

interface CriteresDisponibles {
  crasc: OptionCritere[];
  formations: OptionCritere[];
  volontaire_domaines: OptionCritere[];
  contact_motifs: OptionCritere[];
  types_osc: OptionCritere[];
  categories: OptionCritere[];
  regions: OptionCritere[];
  poles: OptionCritere[];
  task_forces: OptionCritere[];
  categories_ptf: OptionCritere[];
}

/** OSC proposée à la sélection nominative (GET /messages/osc). */
interface OscChoisissable {
  id: number;
  nom: string;
  crasc?: string | null;
  email?: string | null;
}

interface Destinataire {
  nom: string;
  email: string | null;
  type: string;
  a_un_compte: boolean;
}

interface Apercu {
  total: number;
  avec_email: number;
  avec_compte: number;
  sans_email: number;
  apercu: Destinataire[];
}

interface MessageEnvoye {
  id: number;
  objet: string;
  nb_destinataires: number;
  nb_emails: number;
  nb_notifications: number;
  auteur_nom: string | null;
  created_at: string;
}

const CRITERES_VIDES: CriteresDisponibles = {
  crasc: [], types_osc: [], categories: [], regions: [], poles: [], task_forces: [],
  categories_ptf: [], formations: [], volontaire_domaines: [], contact_motifs: [],
};

/** Pièce jointe déposée (POST /messages/pieces-jointes). */
interface PieceJointe {
  nom: string;
  chemin: string;
  taille: number;
  url?: string | null;
}

export default function MessagesGroupesPage() {
  const { user } = useAuth();
  // Un administrateur rattaché à un CRASC n'écrit qu'aux OSC de son CRASC :
  // l'API ramène déjà la sélection à son périmètre, l'écran le dit.
  const limiteAuCrasc = !!user?.is_staff && !user?.is_superuser && !!user?.crasc_id;
  const [criteres, setCriteres] = useState<CriteresDisponibles>(CRITERES_VIDES);
  const [crascIds, setCrascIds] = useState<string[]>([]);
  const [typeIds, setTypeIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [poleIds, setPoleIds] = useState<string[]>([]);
  const [taskForceIds, setTaskForceIds] = useState<string[]>([]);
  const [categoriesPtf, setCategoriesPtf] = useState<string[]>([]);
  // OSC choisies une à une, en plus des critères
  const [oscChoisies, setOscChoisies] = useState<OscChoisissable[]>([]);
  const [rechercheOsc, setRechercheOsc] = useState("");
  const [resultatsOsc, setResultatsOsc] = useState<OscChoisissable[]>([]);
  const [chargementOsc, setChargementOsc] = useState(false);
  // Publics hors annuaire : inscrits, bénévoles, expéditeurs de messages de contact
  const [formationIds, setFormationIds] = useState<string[]>([]);
  const [volontaireDomaines, setVolontaireDomaines] = useState<string[]>([]);
  const [tousLesVolontaires, setTousLesVolontaires] = useState(false);
  const [contactMotifs, setContactMotifs] = useState<string[]>([]);
  // « Emails associés » : adresses hors plateforme (formateurs, PTF, presse…)
  const [emailsAssocies, setEmailsAssocies] = useState<string[]>([]);
  const [saisieEmail, setSaisieEmail] = useState("");
  // Pièces jointes déposées sur le serveur, proposées en téléchargement
  const [pieces, setPieces] = useState<PieceJointe[]>([]);
  const [televersement, setTeleversement] = useState(false);
  const [erreurPiece, setErreurPiece] = useState("");
  const [toutesLesOsc, setToutesLesOsc] = useState(false);
  const [tousLesPtf, setTousLesPtf] = useState(false);

  const [objet, setObjet] = useState("");
  const [message, setMessage] = useState("");
  const [lien, setLien] = useState("");

  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [chargementApercu, setChargementApercu] = useState(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const [historique, setHistorique] = useState<MessageEnvoye[]>([]);
  const [chargementCriteres, setChargementCriteres] = useState(false);

  const chargerCriteres = useCallback(async () => {
    setChargementCriteres(true);
    try {
      const res = await fetchWithAuth(`${API_BASE}/api/v1/messages/criteres`);
      if (res.ok) setCriteres(await res.json());
    } finally {
      setChargementCriteres(false);
    }
  }, []);

  useEffect(() => {
    chargerCriteres();
    chargerHistorique();
  }, [chargerCriteres]);

  // Les effectifs changent au fil des adhésions : on les rafraîchit au retour
  // sur l'onglet, sans attendre un rechargement complet de la page.
  useEffect(() => {
    const auRetour = () => { if (document.visibilityState === "visible") chargerCriteres(); };
    document.addEventListener("visibilitychange", auRetour);
    return () => document.removeEventListener("visibilitychange", auRetour);
  }, [chargerCriteres]);

  function chargerHistorique() {
    fetchWithAuth(`${API_BASE}/api/v1/messages?limit=10`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MessageEnvoye[]) => Array.isArray(data) && setHistorique(data))
      .catch(() => {});
  }

  useEffect(() => {
    const terme = rechercheOsc.trim();
    if (terme.length < 2) { setResultatsOsc([]); return; }
    let annule = false;
    setChargementOsc(true);
    const t = window.setTimeout(() => {
      fetchWithAuth(`${API_BASE}/api/v1/messages/osc?search=${encodeURIComponent(terme)}&limit=20`)
        .then((r) => (r.ok ? r.json() : []))
        .then((data: OscChoisissable[]) => { if (!annule && Array.isArray(data)) setResultatsOsc(data); })
        .catch(() => { if (!annule) setResultatsOsc([]); })
        .finally(() => { if (!annule) setChargementOsc(false); });
    }, 300);
    return () => { annule = true; window.clearTimeout(t); };
  }, [rechercheOsc]);

  const basculerOsc = (osc: OscChoisissable) =>
    setOscChoisies((prev) =>
      prev.some((o) => o.id === osc.id) ? prev.filter((o) => o.id !== osc.id) : [...prev, osc]
    );

  const corpsCriteres = useCallback(() => ({
    crasc_ids: crascIds.map(Number),
    type_osc_ids: typeIds.map(Number),
    categories,
    regions,
    pole_ids: poleIds.map(Number),
    task_force_ids: taskForceIds.map(Number),
    osc_ids: oscChoisies.map((o) => o.id),
    formation_ids: formationIds.map(Number),
    volontaire_domaines: volontaireDomaines,
    tous_les_volontaires: tousLesVolontaires,
    contact_motifs: contactMotifs,
    emails_associes: emailsAssocies,
    ptf_categories: categoriesPtf,
    toutes_les_osc: toutesLesOsc,
    tous_les_ptf: tousLesPtf,
  }), [crascIds, typeIds, categories, regions, poleIds, taskForceIds, oscChoisies, formationIds,
       volontaireDomaines, tousLesVolontaires, contactMotifs, emailsAssocies, categoriesPtf,
       toutesLesOsc, tousLesPtf]);

  const auMoinsUnCritere =
    toutesLesOsc || tousLesPtf || crascIds.length > 0 || typeIds.length > 0 || categories.length > 0 ||
    regions.length > 0 || poleIds.length > 0 || taskForceIds.length > 0 || categoriesPtf.length > 0 ||
    oscChoisies.length > 0 || formationIds.length > 0 || volontaireDomaines.length > 0 ||
    tousLesVolontaires || contactMotifs.length > 0 || emailsAssocies.length > 0;

  // L'aperçu se recalcule dès qu'un critère change : on sait qui sera touché
  useEffect(() => {
    if (!auMoinsUnCritere) { setApercu(null); return; }
    let annule = false;
    setChargementApercu(true);
    fetchWithAuth(`${API_BASE}/api/v1/messages/destinataires`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpsCriteres()),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Apercu | null) => { if (!annule) setApercu(data); })
      .catch(() => {})
      .finally(() => { if (!annule) setChargementApercu(false); });
    return () => { annule = true; };
  }, [corpsCriteres, auMoinsUnCritere]);

  async function deposerPieces(fichiers: FileList | null) {
    if (!fichiers || fichiers.length === 0) return;
    setErreurPiece("");
    setTeleversement(true);
    try {
      for (const fichier of Array.from(fichiers)) {
        const corps = new FormData();
        corps.append("fichier", fichier);
        const res = await fetchWithAuth(`${API_BASE}/api/v1/messages/pieces-jointes`, { method: "POST", body: corps });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "Dépôt impossible.");
        setPieces((prev) => [...prev, data as PieceJointe]);
      }
    } catch (e) {
      setErreurPiece(e instanceof Error ? e.message : "Dépôt impossible.");
    } finally {
      setTeleversement(false);
    }
  }

  function ajouterEmailAssocie() {
    const adresse = saisieEmail.trim().toLowerCase();
    if (!adresse) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) {
      setErreur("Adresse email invalide : " + adresse);
      return;
    }
    setErreur("");
    setEmailsAssocies((prev) => (prev.includes(adresse) ? prev : [...prev, adresse]));
    setSaisieEmail("");
  }

  const tailleLisible = (octets: number) =>
    octets >= 1024 * 1024 ? `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(octets / 1024))} Ko`;

  function basculer(valeur: string, liste: string[], setListe: (v: string[]) => void) {
    setListe(liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);
  }

  async function envoyer() {
    setErreur("");
    setConfirmation("");
    if (!objet.trim() || !message.trim()) {
      setErreur("L'objet et le message sont obligatoires.");
      return;
    }
    if (!apercu || apercu.total === 0) {
      setErreur("Aucun destinataire ne correspond à cette sélection.");
      return;
    }
    if (!confirm(`Envoyer ce message à ${apercu.total} destinataire(s) ?`)) return;

    setEnvoiEnCours(true);
    try {
      const res = await fetchWithAuth(`${API_BASE}/api/v1/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objet: objet.trim(),
          message: message.trim(),
          lien: lien.trim() || null,
          pieces_jointes: pieces,
          criteres: corpsCriteres(),
        }),
      });
      if (res.ok) {
        const data: MessageEnvoye = await res.json();
        setConfirmation(
          `Message envoyé : ${data.nb_emails} email(s) et ${data.nb_notifications} notification(s) pour ${data.nb_destinataires} destinataire(s).`
        );
        setObjet(""); setMessage(""); setLien(""); setPieces([]);
        chargerHistorique();
      } else {
        const corps = await res.json().catch(() => null);
        setErreur(typeof corps?.detail === "string" ? corps.detail : "L'envoi a échoué.");
      }
    } finally {
      setEnvoiEnCours(false);
    }
  }

  const GroupeCases = ({
    titre, options, selection, setSelection, desactive,
  }: {
    titre: string;
    options: OptionCritere[];
    selection: string[];
    setSelection: (v: string[]) => void;
    desactive?: boolean;
  }) => (
    <div className={desactive ? "opacity-40 pointer-events-none" : ""}>
      <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">{titre}</p>
      {options.length === 0 ? (
        <p className="text-xs text-gray-400">Aucune valeur disponible.</p>
      ) : (
        <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
          {options.map((o) => (
            <label key={o.valeur} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer hover:bg-gray-50 rounded px-1 py-0.5">
              <input
                type="checkbox"
                checked={selection.includes(o.valeur)}
                onChange={() => basculer(o.valeur, selection, setSelection)}
                className="accent-[#E05017]"
              />
              <span className="flex-1">{o.libelle}</span>
              {o.nombre != null && <span className="text-xs text-gray-400">{o.nombre}</span>}
            </label>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-4 sm:p-6 font-poppins">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-[#E05017]/10 rounded-xl flex items-center justify-center flex-shrink-0">
          <Send className="w-5 h-5 text-[#E05017]" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Message groupé</h1>
          <p className="text-sm text-gray-500">
            Email et notification dans la plateforme, à une sélection d&apos;OSC ou de PTF
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Destinataires */}
        <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-[#2A591D]" />
            <h2 className="font-bold text-gray-900">Destinataires</h2>
            <button
              onClick={chargerCriteres}
              disabled={chargementCriteres}
              title="Actualiser les effectifs"
              className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${chargementCriteres ? "animate-spin" : ""}`} />
              Actualiser
            </button>
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-4 p-3 rounded-xl border border-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={toutesLesOsc}
              onChange={(e) => setToutesLesOsc(e.target.checked)}
              className="accent-[#E05017]"
            />
            {limiteAuCrasc ? "Toutes les OSC publiées de mon CRASC" : "Toutes les OSC publiées de la plateforme"}
          </label>

          {limiteAuCrasc && (
            <p className="text-xs text-[#2A591D] bg-[#2A591D]/5 border border-[#2A591D]/20 rounded-lg p-3 mb-4">
              Vos envois sont limités aux OSC de votre CRASC : quels que soient les critères cochés,
              aucune organisation d&apos;un autre CRASC ne recevra ce message.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <GroupeCases titre="CRASC" options={criteres.crasc} selection={crascIds} setSelection={setCrascIds} desactive={toutesLesOsc} />
            <GroupeCases titre="Type d'OSC" options={criteres.types_osc} selection={typeIds} setSelection={setTypeIds} desactive={toutesLesOsc} />
            <GroupeCases titre="Catégorie d'OSC" options={criteres.categories} selection={categories} setSelection={setCategories} desactive={toutesLesOsc} />
            <GroupeCases titre="Région" options={criteres.regions} selection={regions} setSelection={setRegions} desactive={toutesLesOsc} />
            <GroupeCases titre="Pôle de concertation" options={criteres.poles} selection={poleIds} setSelection={setPoleIds} desactive={toutesLesOsc} />
            <GroupeCases titre="Task force" options={criteres.task_forces} selection={taskForceIds} setSelection={setTaskForceIds} desactive={toutesLesOsc} />
          </div>

          {/* Publics qui ne sont ni des OSC ni des PTF : chacun s'ajoute au résultat */}
          <div className="mt-5 pt-5 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <GroupeCases
              titre="Inscrits à une formation"
              options={criteres.formations}
              selection={formationIds}
              setSelection={setFormationIds}
            />
            {!limiteAuCrasc && (
              <div>
                <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">Bénévolat</p>
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer mb-1">
                  <input
                    type="checkbox"
                    checked={tousLesVolontaires}
                    onChange={(e) => setTousLesVolontaires(e.target.checked)}
                    className="accent-[#E05017]"
                  />
                  Toutes les sollicitations de bénévolat
                </label>
                <div className={tousLesVolontaires ? "opacity-40 pointer-events-none" : ""}>
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                    {criteres.volontaire_domaines.length === 0 ? (
                      <p className="text-xs text-gray-400">Aucune sollicitation.</p>
                    ) : criteres.volontaire_domaines.map((o) => (
                      <label key={o.valeur} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer hover:bg-gray-50 rounded px-1 py-0.5">
                        <input
                          type="checkbox"
                          checked={volontaireDomaines.includes(o.valeur)}
                          onChange={() => basculer(o.valeur, volontaireDomaines, setVolontaireDomaines)}
                          className="accent-[#E05017]"
                        />
                        <span className="flex-1">{o.libelle}</span>
                        {o.nombre != null && <span className="text-xs text-gray-400">{o.nombre}</span>}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {!limiteAuCrasc && (
              <GroupeCases
                titre="Motif du message de contact"
                options={criteres.contact_motifs}
                selection={contactMotifs}
                setSelection={setContactMotifs}
              />
            )}
          </div>

          {/* Emails associés : destinataires hors plateforme */}
          <div className="mt-5 pt-5 border-t border-gray-100">
            <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">Emails associés</p>
            {emailsAssocies.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {emailsAssocies.map((adresse) => (
                  <button
                    key={adresse}
                    type="button"
                    onClick={() => setEmailsAssocies((prev) => prev.filter((a) => a !== adresse))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2A591D]/10 text-[#2A591D] px-3 py-1 text-xs font-semibold hover:bg-[#2A591D]/20"
                    title="Retirer cette adresse"
                  >
                    {adresse}
                    <span aria-hidden>×</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="email"
                value={saisieEmail}
                onChange={(e) => setSaisieEmail(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouterEmailAssocie(); } }}
                placeholder="formateur@exemple.ci"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#E05017]"
              />
              <button
                type="button"
                onClick={ajouterEmailAssocie}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Ajouter
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Adresses hors plateforme : formateurs, partenaires, presse… Elles reçoivent le message
              au même titre que les destinataires de la sélection.
            </p>
          </div>

          {/* Sélection nominative : s'ajoute au résultat des critères, et permet
              aussi de n'écrire qu'à une poignée d'organisations. */}
          <div className="mt-5 pt-5 border-t border-gray-100">
            <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">
              OSC choisies une à une
            </p>
            {oscChoisies.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {oscChoisies.map((osc) => (
                  <button
                    key={osc.id}
                    type="button"
                    onClick={() => basculerOsc(osc)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#E05017]/10 text-[#E05017] px-3 py-1 text-xs font-semibold hover:bg-[#E05017]/20"
                    title="Retirer de la sélection"
                  >
                    {osc.nom}
                    <span aria-hidden>×</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOscChoisies([])}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-700 underline"
                >
                  Tout retirer
                </button>
              </div>
            )}
            <input
              type="search"
              value={rechercheOsc}
              onChange={(e) => setRechercheOsc(e.target.value)}
              placeholder="Rechercher une OSC par nom, sigle ou région…"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#E05017] focus:border-[#E05017]"
            />
            {chargementOsc && <p className="text-xs text-gray-400 mt-2">Recherche…</p>}
            {!chargementOsc && rechercheOsc.trim().length >= 2 && resultatsOsc.length === 0 && (
              <p className="text-xs text-gray-400 mt-2">Aucune OSC ne correspond.</p>
            )}
            {resultatsOsc.length > 0 && (
              <div className="mt-2 space-y-1 max-h-52 overflow-y-auto pr-1 border border-gray-100 rounded-lg p-2">
                {resultatsOsc.map((osc) => (
                  <label
                    key={osc.id}
                    className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer hover:bg-gray-50 rounded px-1 py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={oscChoisies.some((o) => o.id === osc.id)}
                      onChange={() => basculerOsc(osc)}
                      className="accent-[#E05017]"
                    />
                    <span className="flex-1">{osc.nom}</span>
                    {osc.crasc && <span className="text-xs text-gray-400">{osc.crasc}</span>}
                    {!osc.email && <span className="text-xs text-amber-600">sans email</span>}
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-gray-500 mt-2">
              Ces organisations s&apos;ajoutent au résultat des critères ci-dessus. Sans autre critère,
              le message ne part qu&apos;à elles.
            </p>
          </div>

          {/* Les PTF ne sont pas des OSC : sélection indépendante, qui s'ajoute.
              Nationaux, ils ne sont pas proposés à un administrateur de CRASC. */}
          <div className={`mt-5 pt-5 border-t border-gray-100 ${limiteAuCrasc ? "hidden" : ""}`}>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-3 p-3 rounded-xl border border-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={tousLesPtf}
                onChange={(e) => setTousLesPtf(e.target.checked)}
                className="accent-[#2A591D]"
              />
              Tous les partenaires techniques et financiers
            </label>
            <GroupeCases
              titre="Partenaires techniques et financiers (par catégorie)"
              options={criteres.categories_ptf}
              selection={categoriesPtf}
              setSelection={setCategoriesPtf}
              desactive={tousLesPtf}
            />
          </div>

          <p className="text-xs text-gray-500 mt-4 bg-gray-50 border border-gray-100 rounded-lg p-3">
            Les critères OSC se combinent : cocher « CRASC Nord » et « Organisation de femmes »
            vise les organisations de femmes du CRASC Nord. Les task forces sont des groupes d&apos;OSC
            de l&apos;espace collaboratif. La sélection de PTF est indépendante et s&apos;ajoute au résultat.
          </p>
        </div>

        {/* Aperçu */}
        <div className="bg-white border border-gray-200 rounded-xl p-5">
          <h2 className="font-bold text-gray-900 mb-3">Qui va recevoir ?</h2>
          {!auMoinsUnCritere ? (
            <p className="text-sm text-gray-500">Sélectionnez au moins un critère.</p>
          ) : chargementApercu ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Calcul…
            </div>
          ) : apercu ? (
            <>
              <p className="text-3xl font-bold text-[#E05017]">{apercu.total}</p>
              <p className="text-xs text-gray-500 mb-3">destinataire(s)</p>
              <ul className="text-sm text-gray-700 space-y-1 mb-3">
                <li>{apercu.avec_email} recevront un email</li>
                <li>{apercu.avec_compte} verront la notification dans la plateforme</li>
                {apercu.sans_email > 0 && (
                  <li className="text-amber-700 flex items-start gap-1">
                    <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    {apercu.sans_email} sans adresse email enregistrée
                  </li>
                )}
              </ul>
              {apercu.apercu.length > 0 && (
                <div className="border-t border-gray-100 pt-2 max-h-40 overflow-y-auto">
                  {apercu.apercu.map((d, i) => (
                    <p key={i} className="text-xs text-gray-600 truncate">
                      {d.nom}{d.email ? ` — ${d.email}` : " — sans email"}
                    </p>
                  ))}
                  {apercu.total > apercu.apercu.length && (
                    <p className="text-xs text-gray-400 mt-1">… et {apercu.total - apercu.apercu.length} autre(s)</p>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Message */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 mt-5">
        <h2 className="font-bold text-gray-900 mb-3">Message</h2>
        <div className="space-y-3">
          <input
            type="text"
            value={objet}
            onChange={(e) => setObjet(e.target.value)}
            placeholder="Objet du message"
            maxLength={200}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E05017]"
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={8}
            placeholder="Contenu du message…"
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E05017] resize-y"
          />
          <input
            type="url"
            value={lien}
            onChange={(e) => setLien(e.target.value)}
            placeholder="Lien à inclure (facultatif) — https://…"
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E05017]"
          />

          {/* Pièces jointes : déposées sur le serveur, envoyées en lien de téléchargement */}
          <div className="border border-dashed border-gray-300 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                <Paperclip className="w-4 h-4" />
                Joindre un fichier
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => { deposerPieces(e.target.files); e.target.value = ""; }}
                />
              </label>
              {televersement && <span className="text-sm text-gray-500 inline-flex items-center gap-1"><Loader2 className="w-4 h-4 animate-spin" /> Dépôt en cours…</span>}
              <span className="text-xs text-gray-500">PDF, Word, image, audio, vidéo — 25 Mo par fichier</span>
            </div>
            {erreurPiece && <p className="text-sm text-red-600 mt-2">{erreurPiece}</p>}
            {pieces.length > 0 && (
              <ul className="mt-3 space-y-1">
                {pieces.map((piece, i) => (
                  <li key={`${piece.chemin}-${i}`} className="flex items-center gap-2 text-sm text-gray-700">
                    <Paperclip className="w-3.5 h-3.5 text-gray-400" />
                    <span className="flex-1 truncate">{piece.nom}</span>
                    <span className="text-xs text-gray-400">{tailleLisible(piece.taille)}</span>
                    <button
                      type="button"
                      onClick={() => setPieces((prev) => prev.filter((_, j) => j !== i))}
                      className="text-gray-400 hover:text-red-600"
                      title="Retirer"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-gray-500 mt-2">
              Les fichiers ne voyagent pas dans l&apos;email : le message porte un lien de téléchargement,
              pour ne pas dégrader la délivrabilité des envois de la plateforme.
            </p>
          </div>

          {erreur && <p className="text-sm text-red-600">{erreur}</p>}
          {confirmation && (
            <p className="text-sm text-green-700 flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {confirmation}
            </p>
          )}

          <div className="flex justify-end">
            <button
              onClick={envoyer}
              disabled={envoiEnCours || !auMoinsUnCritere || !objet.trim() || !message.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E05017] text-white text-sm font-semibold rounded-xl hover:bg-[#c7450f] disabled:opacity-40 transition-colors"
            >
              {envoiEnCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Envoyer{apercu ? ` à ${apercu.total} destinataire(s)` : ""}
            </button>
          </div>
        </div>
      </div>

      {/* Historique des envois */}
      {historique.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 mt-5">
          <div className="flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-gray-500" />
            <h2 className="font-bold text-gray-900">Derniers envois</h2>
          </div>
          <div className="divide-y divide-gray-100">
            {historique.map((m) => (
              <div key={m.id} className="py-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{m.objet}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(m.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {m.auteur_nom ? ` — ${m.auteur_nom}` : ""}
                  </p>
                </div>
                <p className="text-xs text-gray-600 whitespace-nowrap">
                  {m.nb_destinataires} dest. · {m.nb_emails} email(s)
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
