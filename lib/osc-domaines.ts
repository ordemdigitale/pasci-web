import { useEffect, useState } from "react";
import { API_ENDPOINTS } from "@/lib/api-config";
import { normaliser } from "@/lib/pole-membres";

export type DomaineOption = { value: string; label: string };

// Liste de secours, utilisée seulement si l'API des pôles ne répond pas.
// La référence est la liste des pôles de concertation actifs (useDomainesPrioritaires) :
// chaque pôle correspond à un domaine prioritaire, et le 1er domaine d'une OSC
// détermine son pôle.
export const DOMAINE_PRIORITAIRE_OPTIONS: DomaineOption[] = [
  { value: "Agriculture, sylviculture et pêche", label: "Agriculture, sylviculture et pêche" },
  { value: "Autres multi-secteurs", label: "Autres multi-secteurs" },
  { value: "Banques et services financiers", label: "Banques et services financiers" },
  { value: "Commerce et tourisme", label: "Commerce et tourisme" },
  { value: "Communication", label: "Communication" },
  { value: "Distribution d'eau et assainissement", label: "Distribution d'eau et assainissement" },
  { value: "Éducation", label: "Éducation" },
  { value: "Energie", label: "Energie" },
  { value: "Entreprises et autres services", label: "Entreprises et autres services" },
  { value: "Gouvernement, société civile, paix et sécurité", label: "Gouvernement, société civile, paix et sécurité" },
  { value: "Industrie, mines et constructions", label: "Industrie, mines et constructions" },
  { value: "Infrastructure et services sociaux divers", label: "Infrastructure et services sociaux divers" },
  { value: "Programme pour la Population", label: "Programme pour la Population" },
  { value: "Protection de l’environnement, général", label: "Protection de l’environnement, général" },
  { value: "Santé", label: "Santé" },
  { value: "Soutien budgétaire", label: "Soutien budgétaire" },
  { value: "Transports et entreposage", label: "Transports et entreposage" },
];

/**
 * Domaines prioritaires = pôles de concertation actifs (même liste partout :
 * adhésion, profil OSC, admin, annuaire). Un pôle ajouté, renommé ou fusionné
 * dans l'admin apparaît donc automatiquement dans tous les formulaires.
 */
export function useDomainesPrioritaires(): DomaineOption[] {
  const [options, setOptions] = useState<DomaineOption[]>(DOMAINE_PRIORITAIRE_OPTIONS);

  useEffect(() => {
    let annule = false;
    fetch(`${API_ENDPOINTS.forum.poles}?limit=100`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const poles: { name?: string }[] = Array.isArray(data) ? data : data?.items ?? [];
        const noms = poles.map((p) => (p.name || "").trim()).filter(Boolean);
        if (!annule && noms.length > 0) {
          setOptions(
            noms
              .sort((a, b) => a.localeCompare(b, "fr"))
              .map((nom) => ({ value: nom, label: nom }))
          );
        }
      })
      .catch(() => {
        /* liste de secours conservée */
      });
    return () => {
      annule = true;
    };
  }, []);

  return options;
}

/**
 * Garde visible la valeur déjà enregistrée d'une OSC même si elle n'existe
 * pas dans la liste (ancien domaine, pôle renommé, région saisie librement),
 * pour ne pas l'effacer silencieusement à l'enregistrement.
 */
export function avecValeurActuelle(options: DomaineOption[], valeur?: string | null): DomaineOption[] {
  if (!valeur || options.some((o) => o.value === valeur)) return options;
  return [{ value: valeur, label: `${valeur} (valeur actuelle)` }, ...options];
}

/**
 * Libellé réel d'un domaine saisi librement.
 *
 * Plusieurs fiches portent un paragraphe entier dans le champ « domaines »
 * (« •\tÉducation : Amélioration des systèmes éducatifs… »). On retire la
 * puce et la tabulation de tête, puis on garde ce qui précède le premier
 * deux-points : sans cela « Éducation » et sa version rédigée comptent pour
 * deux domaines distincts.
 */
function libelleDomaine(valeur: string): string {
  // Les parenthèses d'abord : « Capital humain (ex : formation…) » cacherait
  // sinon un deux-points qui tronquerait le libellé à « Capital humain (ex ».
  const sansPuce = valeur.replace(/^[•·\-*\s\t]+/, "").replace(/\([^)]*\)/g, " ");
  const avantDeuxPoints = sansPuce.split(/\s:\s|\s:$/)[0];
  const propre = avantDeuxPoints.replace(/[\s,;.]+$/, "").replace(/\s+/g, " ").trim();
  return propre || valeur.trim();
}

/** Entre deux écritures d'un même domaine, garde la mieux formée : accentuée, puis capitalisée. */
function mieuxEcrit(candidat: string, actuel: string): boolean {
  const accents = (v: string) => v.length - v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").length;
  if (accents(candidat) !== accents(actuel)) return accents(candidat) > accents(actuel);
  const capitalise = (v: string) => v.slice(0, 1) !== v.slice(0, 1).toLowerCase();
  if (capitalise(candidat) !== capitalise(actuel)) return capitalise(candidat);
  return false;
}

/**
 * Dédoublonne une liste de domaines saisis librement : « Éducation »,
 * « education » et « Education  » ne comptent que pour un seul domaine.
 * Les compteurs « Domaines couverts » s'appuient dessus pour ne plus
 * surévaluer le nombre de domaines.
 */
export function domainesUniques(domaines: (string | null | undefined)[]): string[] {
  const retenus = new Map<string, string>();
  for (const brut of domaines) {
    const libelle = libelleDomaine((brut || "").trim());
    const cle = normaliser(libelle);
    if (!cle) continue;
    const actuel = retenus.get(cle);
    if (actuel === undefined || mieuxEcrit(libelle, actuel)) retenus.set(cle, libelle);
  }
  return [...retenus.values()].sort((a, b) => a.localeCompare(b, "fr"));
}

export const MAX_DOMAINES_PRIORITAIRES = 5;

/** « 1er domaine prioritaire », « 2ème domaine prioritaire »... */
export function labelDomainePrioritaire(index: number): string {
  return index === 0 ? "1er domaine prioritaire" : `${index + 1}ème domaine prioritaire`;
}

export type LigneDomaine<C extends string> = { champ: C; index: number; label: string };

/**
 * Gère une liste dynamique de domaines prioritaires au-dessus des champs fixes
 * (domaine_prioritaire, _2, ... _5) : on n'affiche que les lignes utilisées,
 * l'utilisateur ajoute une ligne quand il en a besoin et peut en supprimer une.
 * La suppression décale les valeurs suivantes pour ne jamais laisser de trou,
 * le 1er domaine restant le pôle de concertation de l'OSC.
 */
export function useDomainesDynamiques<C extends string>(
  champs: readonly C[],
  valeursActuelles: readonly (string | null | undefined)[],
  ecrire: (champ: C, valeur: string) => void
) {
  const valeurs = champs.map((_, i) => (valeursActuelles[i] || "").trim());
  // Dernière ligne renseignée : garde visibles d'éventuels trous d'anciennes données
  const minLignes = Math.max(1, valeurs.reduce((acc, v, i) => (v ? i + 1 : acc), 0));
  const [nbSouhaite, setNbSouhaite] = useState(1);
  const nbLignes = Math.min(champs.length, Math.max(minLignes, nbSouhaite));

  const lignes: LigneDomaine<C>[] = champs
    .slice(0, nbLignes)
    .map((champ, index) => ({ champ, index, label: labelDomainePrioritaire(index) }));

  function ajouter() {
    setNbSouhaite(Math.min(nbLignes + 1, champs.length));
  }

  function supprimer(index: number) {
    const restantes = valeurs.filter((_, i) => i !== index);
    champs.forEach((champ, i) => ecrire(champ, restantes[i] ?? ""));
    setNbSouhaite(Math.max(1, nbLignes - 1));
  }

  /** Options d'une ligne : on masque les domaines déjà choisis sur les autres lignes. */
  function optionsLigne(index: number, options: DomaineOption[]): DomaineOption[] {
    const prises = valeurs.filter((v, i) => i !== index && v);
    return avecValeurActuelle(
      options.filter((o) => !prises.includes(o.value)),
      valeurs[index]
    );
  }

  return {
    lignes,
    ajouter,
    supprimer,
    optionsLigne,
    peutAjouter: nbLignes < champs.length,
    peutSupprimer: nbLignes > 1,
  };
}
