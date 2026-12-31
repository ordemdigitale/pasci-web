// lib/fetch-formations.ts | Functions to fetch formations from API
import { getToken } from "@/lib/auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface IFormationRubrique {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  color: string | null;
  is_active: boolean;
  created_at: string;
}

export interface IFormation {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  trainer: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  registration_deadline: string | null;
  max_participants: number | null;
  current_participants: number;
  is_published: boolean;
  is_full: boolean;
  is_completed: boolean;
  /** Calculé par l'API : marquée terminée ou date de fin passée. */
  est_terminee?: boolean;
  /** Calculé par l'API : ni terminée, ni date limite d'inscription dépassée. */
  inscriptions_ouvertes?: boolean;
  /** Note minimale (%) à l'évaluation finale pour obtenir le certificat. */
  note_minimale?: number;
  type: string;
  price: number | null;
  thumbnail_path: string;
  thumbnail_url: string;
  registration_link: string | null;
  materials_link: string | null;
  rubrique_id: number | null;
  rubrique?: IFormationRubrique | null;
  crasc_id: number | null;
  osc_id: number | null;
  categorie: string | null;
  /** en_ligne | presentiel | hybride */
  mode?: string | null;
  duree_heures?: number | null;
  /** attestation | certificat | diplome | neant */
  document_delivre?: string | null;
  competences_requises?: string | null;
  /** Lien Zoom/Teams : renvoyé aux inscrits et au staff seulement */
  lien_visio?: string | null;
  chronogramme?: string | null;
  /** Épinglée en tête de la page Formations */
  is_pinned?: boolean;
  /** Formation commune à tous les CRASC */
  tous_crasc?: boolean;
  crasc?: {
    id: number;
    name: string;
    slug: string;
  } | null;
  osc?: {
    id: number;
    name: string;
    slug: string;
  } | null;
  created_at: string;
  updated_at: string;
  statut_publication?: "brouillon" | "en_attente" | "publie" | "rejete";
}

export interface FormationFilters {
  skip?: number;
  limit?: number;
  published_only?: boolean;
  upcoming_only?: boolean;
  search?: string;
  crasc_id?: number;
  osc_id?: number;
  rubrique_id?: number;
  statut?: "terminees" | "en_cours" | "a_venir";
}

/**
 * Fetch all formations with optional filters
 */
export async function fetchAllFormations(
  filters: FormationFilters = {}
): Promise<IFormation[]> {
  const params = new URLSearchParams();

  if (filters.skip !== undefined) params.append("skip", filters.skip.toString());
  if (filters.limit !== undefined) params.append("limit", filters.limit.toString());
  if (filters.published_only) params.append("published_only", "true");
  if (filters.upcoming_only) params.append("upcoming_only", "true");
  if (filters.search) params.append("search", filters.search);
  if (filters.crasc_id !== undefined) params.append("crasc_id", filters.crasc_id.toString());
  if (filters.osc_id !== undefined) params.append("osc_id", filters.osc_id.toString());
  if (filters.rubrique_id !== undefined) params.append("rubrique_id", filters.rubrique_id.toString());
  if (filters.statut) params.append("statut", filters.statut);

  const url = `${API_BASE_URL}/api/v1/formations${params.toString() ? `?${params.toString()}` : ""}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Problème de chargement des formations.");
  }

  return response.json();
}

/**
 * Fetch upcoming published formations
 */
export async function fetchUpcomingFormations(
  limit: number = 5
): Promise<IFormation[]> {
  const params = new URLSearchParams();
  params.append("limit", limit.toString());

  const url = `${API_BASE_URL}/api/v1/formations/upcoming?${params.toString()}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Problème de chargement des formations à venir.");
  }

  return response.json();
}

/**
 * Fetch a single formation by slug
 */
export async function getFormationBySlug(
  formation_slug: string
): Promise<IFormation> {
  const token = getToken();
  const headers: HeadersInit = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(
    `${API_BASE_URL}/api/v1/formations/${formation_slug}`,
    {
      method: "GET",
      headers,
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error("Problème de chargement de la formation.");
  }

  return response.json();
}

/**
 * Fetch active rubriques
 */
export async function fetchAllRubriques(): Promise<IFormationRubrique[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/formations/rubriques`, {
    cache: "no-store",
  });
  if (!response.ok) return [];
  return response.json();
}

/**
 * Inscrire un participant à une formation
 */
/** Informations complémentaires demandées à l'inscription (retours PdoC). */
export interface DetailsInscription {
  /** OSC, institution ou structure représentée */
  organisation?: string;
  /** Centre, Est, Nord, Ouest ou Sud */
  zone_crasc?: string;
  /** resident : habite la ville où se tient la formation */
  residence?: "resident" | "non_resident";
  /** Formation hybride : présentiel ou en ligne */
  mode_participation?: "presentiel" | "en_ligne";
}

export async function inscrireFormation(
  formation_slug: string,
  participant_nom: string,
  participant_prenoms: string,
  participant_email: string,
  participant_phone?: string,
  categorie_acteur?: string,
  details?: DetailsInscription,
): Promise<{ id: number; participant_name: string; participant_email: string }> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/formations/${formation_slug}/inscrire`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        participant_nom, participant_prenoms, participant_email,
        participant_phone, categorie_acteur,
        organisation: details?.organisation || null,
        zone_crasc: details?.zone_crasc || null,
        residence: details?.residence || null,
        mode_participation: details?.mode_participation || null,
      }),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Erreur lors de l'inscription.");
  }
  return response.json();
}

/** Détail d'un mode de participation (places restantes). */
export interface PlacesMode {
  maximum: number | null;
  pris: number;
  restantes: number | null;
  ouvert: boolean;
}

export interface PlacesFormation {
  mode: string | null;
  presentiel: PlacesMode;
  en_ligne: PlacesMode;
  modes_ouverts: ("presentiel" | "en_ligne")[];
  complet: boolean;
}

/**
 * Places restantes par mode : le formulaire d'inscription ne propose que les
 * modes encore ouverts (présentiel complet → seule l'option en ligne reste).
 */
export async function getPlacesFormation(slug: string): Promise<PlacesFormation | null> {
  const response = await fetch(`${API_BASE_URL}/api/v1/formations/${slug}/places`, { cache: "no-store" });
  if (!response.ok) return null;
  return response.json();
}

/**
 * Vérifier un certificat par code
 */
export async function verifierCertificat(code: string): Promise<{
  code: string;
  formation_title: string;
  participant_name: string;
  participant_email: string;
  issued_at: string;
} | null> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/formations/certificats/verifier/${code}`,
    { cache: "no-store" }
  );
  if (!response.ok) return null;
  return response.json();
}

/**
 * Register to a formation (increments participant count)
 */
export async function registerToFormation(
  formation_slug: string
): Promise<{
  message: string;
  formation: string;
  current_participants: number;
  is_full: boolean;
}> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/formations/${formation_slug}/register`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    }
  );

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || "Erreur lors de l'inscription.");
  }

  return response.json();
}

export const MODES_FORMATION = [
  { valeur: "en_ligne", libelle: "En ligne" },
  { valeur: "presentiel", libelle: "Présentiel" },
  { valeur: "hybride", libelle: "Hybride" },
] as const;

export const DOCUMENTS_DELIVRES = [
  { valeur: "attestation", libelle: "Attestation" },
  { valeur: "certificat", libelle: "Certificat" },
  { valeur: "diplome", libelle: "Diplôme" },
  { valeur: "neant", libelle: "Néant" },
] as const;

/** Libellé d'un mode ou d'un document délivré (« Hybride », « Certificat »…). */
export function libelleFiche(liste: readonly { valeur: string; libelle: string }[], valeur?: string | null) {
  return liste.find((x) => x.valeur === valeur)?.libelle ?? null;
}

/**
 * Mode d'une formation : le champ « mode » s'il est renseigné, sinon déduit
 * du lieu comme avant (pas de lieu ou « en ligne » / « distance » → en ligne).
 */
export function modeFormation(f: Pick<IFormation, "mode" | "location">): string {
  if (f.mode) return f.mode;
  const lieu = (f.location || "").toLowerCase();
  return !lieu || lieu.includes("ligne") || lieu.includes("online") || lieu.includes("distance") ? "en_ligne" : "presentiel";
}

export const FORMATION_CATEGORIES = [
  "Gouvernance et vie associative",
  "Planification stratégique et opérationnelle",
  "Gestion de projets et suivi-évaluation",
  "Procédures internes et reporting",
  "Communication et visibilité",
  "Mobilisation des ressources",
  "Mise en réseau et partenariats",
  "Plaidoyer et influence",
  "Prévention et résolution des conflits",
  "Égalité et genre",
  "Procédures européennes (PRAG)",
  "Outils numériques",
  "Théorie et histoire de la société civile",
  "Autres",
] as const;

/** « 09h00 » : heure saisie dans l'admin (l'API renvoie la date sans fuseau). */
function heure(date: string) {
  const d = new Date(date);
  return `${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Créneau horaire d'une formation : « 09h00 – 17h00 », « À partir de 09h00 »,
 * ou null quand aucune heure n'a été saisie (minuit).
 */
export function creneauHoraire(debut?: string | null, fin?: string | null): string | null {
  if (!debut) return null;
  const hDebut = heure(debut);
  const hFin = fin ? heure(fin) : null;
  const avecFin = !!hFin && hFin !== "00h00" && hFin !== hDebut;
  if (hDebut === "00h00" && !avecFin) return null;
  return avecFin ? `${hDebut} – ${hFin}` : `À partir de ${hDebut}`;
}
