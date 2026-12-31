"use client";

import { useState } from "react";
import { ecrireOrganes, lireOrganes, ORGANES_GOUVERNANCE, SaisieOrganes } from "@/lib/osc-organes";

/** Cases à cocher des organes de gouvernance ; la valeur reste le texte enregistré en base. */
export default function OrganesGouvernance({
  valeur,
  onChange,
}: {
  valeur?: string;
  onChange: (texte: string) => void;
}) {
  const source = valeur ?? "";
  const [saisie, setSaisie] = useState(() => ({ source, ...lireOrganes(source) }));
  // Valeur changée par le formulaire (chargement de la fiche, réinitialisation)
  if (saisie.source !== source) setSaisie({ source, ...lireOrganes(source) });

  const maj = (nouvelle: SaisieOrganes) => {
    const texte = ecrireOrganes(nouvelle);
    setSaisie({ source: texte, ...nouvelle });
    onChange(texte);
  };

  return (
    <div role="group" aria-label="Organes de gouvernance">
      <div className="grid gap-2 sm:grid-cols-2">
        {ORGANES_GOUVERNANCE.map(({ code, label }) => {
          const coche = saisie.codes.includes(code);
          return (
            <label key={code} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={coche}
                onChange={() =>
                  maj({
                    codes: coche ? saisie.codes.filter((c) => c !== code) : [...saisie.codes, code],
                    autre: saisie.autre,
                  })
                }
                className="h-4 w-4 flex-shrink-0 accent-[#2A591D]"
              />
              {label} ({code})
            </label>
          );
        })}
      </div>
      <input
        type="text"
        value={saisie.autre}
        onChange={(e) => maj({ codes: saisie.codes, autre: e.target.value })}
        placeholder="Autre organe (facultatif)"
        aria-label="Autre organe de gouvernance"
        className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#2A591D]"
      />
    </div>
  );
}
