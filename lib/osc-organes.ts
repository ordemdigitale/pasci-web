/**
 * Organes de gouvernance d'une OSC (fiche de collecte PdoC).
 *
 * La base garde un texte libre : les cases cochées y sont écrites sous la forme
 * « Assemblée Générale (AG), Bureau exécutif (BE) ». Les anciennes saisies sont
 * relues, et ce qui n'est pas reconnu est conservé dans « autre ».
 */
export const ORGANES_GOUVERNANCE = [
  { code: "AG", label: "Assemblée Générale" },
  { code: "CA", label: "Conseil d'Administration" },
  { code: "BE", label: "Bureau exécutif" },
  { code: "CC", label: "Commissariat aux Comptes" },
  { code: "DE", label: "Direction exécutive" },
  { code: "CG", label: "Comité de gestion" },
  { code: "CS", label: "Comité de surveillance" },
];

export interface SaisieOrganes {
  codes: string[];
  autre: string;
}

const normaliser = (texte: string) =>
  texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`]/g, "'").toLowerCase();

export function lireOrganes(texte?: string | null): SaisieOrganes {
  const codes = new Set<string>();
  const autres: string[] = [];
  for (const morceau of (texte ?? "").split(/[,;\n/]+|\s+et\s+/)) {
    const reconnus: string[] = [];
    let reste = morceau;
    for (const { code } of ORGANES_GOUVERNANCE) {
      const sansCode = reste.replace(new RegExp(`\\b${code}\\b`, "g"), " ");
      if (sansCode !== reste) reconnus.push(code);
      reste = sansCode;
    }
    reste = normaliser(reste);
    for (const { code, label } of ORGANES_GOUVERNANCE) {
      if (reste.includes(normaliser(label))) {
        reconnus.push(code);
        reste = reste.replace(normaliser(label), " ");
      }
    }
    // Un morceau n'est coché que s'il est entièrement compris : sinon on garde le texte saisi
    if (/[a-z0-9]/.test(reste)) autres.push(morceau.trim());
    else reconnus.forEach((code) => codes.add(code));
  }
  return { codes: [...codes], autre: autres.join(", ") };
}

export function ecrireOrganes({ codes, autre }: SaisieOrganes): string {
  return [
    ...ORGANES_GOUVERNANCE.filter(({ code }) => codes.includes(code)).map(({ code, label }) => `${label} (${code})`),
    autre.trim(),
  ]
    .filter(Boolean)
    .join(", ");
}
