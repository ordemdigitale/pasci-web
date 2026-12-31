"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, Loader2, Save, Trash2, History, Target } from "lucide-react";
import { fetchWithAuth } from "@/lib/auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Question { code: string; libelle: string }
interface Domaine { code: string; libelle: string; questions: Question[] }
interface Echelon { valeur: number; libelle: string; detail: string }
interface Niveau { code: string; libelle: string; min: number; max: number; hex: string }

interface Referentiel {
  domaines: Domaine[];
  echelle: Echelon[];
  niveaux: Niveau[];
  questions: number;
  score_maximum: number;
}

interface DomaineRestitue {
  code: string;
  libelle: string;
  score: number;
  maximum: number;
  maximum_theorique: number;
  repondues: number;
  questions: number;
  pourcentage: number;
}

interface Restitution {
  score: number;
  maximum: number;
  maximum_theorique: number;
  pourcentage: number;
  repondues: number;
  questions: number;
  complete: boolean;
  niveau: Niveau;
  domaines: DomaineRestitue[];
  axes_de_renforcement: string[];
}

interface Evaluation {
  id: number;
  statut: "brouillon" | "validee";
  date_evaluation: string | null;
  reponses: Record<string, number>;
  commentaire: string | null;
  recommandations: string | null;
  evaluateur_nom: string | null;
  created_at: string;
  restitution: Restitution;
}

/** Diagnostic des capacités organisationnelles (OCD) d'une OSC. */
export default function EvaluationOcdPage() {
  const { oscSlug } = useParams<{ oscSlug: string }>();

  const [referentiel, setReferentiel] = useState<Referentiel | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");

  // Saisie en cours : évaluation reprise ou nouvelle
  const [evaluationId, setEvaluationId] = useState<number | null>(null);
  const [reponses, setReponses] = useState<Record<string, number>>({});
  const [commentaire, setCommentaire] = useState("");
  const [recommandations, setRecommandations] = useState("");

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const [refRes, listeRes] = await Promise.all([
        fetchWithAuth(`${API_BASE_URL}/api/v1/crasc/osc/ocd/referentiel`),
        fetchWithAuth(`${API_BASE_URL}/api/v1/crasc/osc/${oscSlug}/ocd`),
      ]);
      if (refRes.ok) setReferentiel(await refRes.json());
      if (listeRes.ok) setEvaluations(await listeRes.json());
    } catch {
      setErreur("Chargement impossible.");
    } finally {
      setChargement(false);
    }
  }, [oscSlug]);

  useEffect(() => { if (oscSlug) charger(); }, [charger, oscSlug]);

  function reprendre(evaluation: Evaluation) {
    setEvaluationId(evaluation.id);
    setReponses(evaluation.reponses || {});
    setCommentaire(evaluation.commentaire || "");
    setRecommandations(evaluation.recommandations || "");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function nouvelle() {
    setEvaluationId(null);
    setReponses({});
    setCommentaire("");
    setRecommandations("");
    setMessage("");
  }

  async function enregistrer(statut: "brouillon" | "validee") {
    setEnregistrement(true);
    setErreur("");
    setMessage("");
    try {
      const corps = { reponses, commentaire, recommandations, statut };
      const res = await fetchWithAuth(
        evaluationId
          ? `${API_BASE_URL}/api/v1/crasc/osc/ocd/${evaluationId}`
          : `${API_BASE_URL}/api/v1/crasc/osc/${oscSlug}/ocd`,
        {
          method: evaluationId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corps),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "Enregistrement impossible.");
      setEvaluationId(data.id);
      setMessage(statut === "validee" ? "Diagnostic validé." : "Brouillon enregistré.");
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setEnregistrement(false);
    }
  }

  async function supprimer(id: number) {
    if (!confirm("Supprimer ce diagnostic ?")) return;
    await fetchWithAuth(`${API_BASE_URL}/api/v1/crasc/osc/ocd/${id}`, { method: "DELETE" });
    if (evaluationId === id) nouvelle();
    await charger();
  }

  // Restitution calculée à la volée pendant la saisie, avec les mêmes règles
  // que l'API : le pourcentage ne porte que sur les questions cotées.
  const restitutionLocale = (): Restitution | null => {
    if (!referentiel) return null;
    let score = 0;
    let maximum = 0;
    const domaines = referentiel.domaines.map((domaine) => {
      const notees = domaine.questions.filter((q) => reponses[q.code] !== undefined);
      const obtenu = notees.reduce((somme, q) => somme + reponses[q.code], 0);
      const max = notees.length * 3;
      score += obtenu;
      maximum += max;
      return {
        code: domaine.code,
        libelle: domaine.libelle,
        score: obtenu,
        maximum: max,
        maximum_theorique: domaine.questions.length * 3,
        repondues: notees.length,
        questions: domaine.questions.length,
        pourcentage: max ? Math.round((1000 * obtenu) / max) / 10 : 0,
      };
    });
    const pourcentage = maximum ? Math.round((1000 * score) / maximum) / 10 : 0;
    const niveau =
      referentiel.niveaux.find((n) => pourcentage >= n.min && pourcentage <= n.max) ?? referentiel.niveaux[0];
    const repondues = Object.keys(reponses).length;
    return {
      score, maximum, maximum_theorique: referentiel.score_maximum, pourcentage,
      repondues, questions: referentiel.questions, complete: repondues === referentiel.questions,
      niveau, domaines,
      axes_de_renforcement: domaines
        .filter((d) => d.maximum && d.pourcentage < 67)
        .sort((a, b) => a.pourcentage - b.pourcentage)
        .slice(0, 3)
        .map((d) => d.libelle),
    };
  };

  const restitution = restitutionLocale();
  const dateCourte = (valeur: string | null) =>
    valeur ? new Date(valeur).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—";

  if (chargement) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-[#2a591d]" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl font-poppins">
      <Link
        href={`/admin/gestion-des-crasc/osc/${oscSlug}`}
        className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-[#2a591d] mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Retour à la fiche de l&apos;OSC
      </Link>

      <div className="flex items-center gap-3 mb-2">
        <div className="p-2 bg-[#2a591d]/10 rounded-lg">
          <ClipboardCheck className="w-6 h-6 text-[#2a591d]" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Diagnostic des capacités organisationnelles</h1>
      </div>
      <p className="text-sm text-gray-500 mb-6">
        {referentiel?.questions} questions réparties en {referentiel?.domaines.length} domaines, cotées de 0 à 3.
        Le score ne porte que sur les questions renseignées : un diagnostic partiel n&apos;est pas pénalisé.
      </p>

      {/* Restitution */}
      {restitution && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
          <div className="flex flex-wrap items-end gap-6 mb-4">
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Score</p>
              <p className="text-3xl font-bold text-gray-900">
                {restitution.score}
                <span className="text-base font-semibold text-gray-400"> / {restitution.maximum || restitution.maximum_theorique}</span>
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Niveau de maturité</p>
              <p className="text-lg font-bold" style={{ color: restitution.niveau.hex }}>
                {restitution.niveau.libelle} · {restitution.pourcentage} %
              </p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-xs text-gray-500">
                {restitution.repondues} / {restitution.questions} questions cotées
              </p>
              {!restitution.complete && (
                <p className="text-xs text-amber-600 font-semibold">Diagnostic incomplet</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {restitution.domaines.map((domaine) => (
              <div key={domaine.code}>
                <div className="flex items-center justify-between text-xs text-gray-600 mb-0.5">
                  <span>{domaine.libelle}</span>
                  <span className="font-semibold text-gray-800">
                    {domaine.score} / {domaine.maximum || domaine.maximum_theorique}
                    <span className="text-gray-400"> · {domaine.repondues}/{domaine.questions} cotées</span>
                  </span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${domaine.pourcentage}%`, backgroundColor: restitution.niveau.hex }}
                  />
                </div>
              </div>
            ))}
          </div>

          {restitution.axes_de_renforcement.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Target className="w-4 h-4 text-[#E05017]" />
              <span className="text-xs font-bold text-gray-700 uppercase tracking-wide">Axes de renforcement</span>
              {restitution.axes_de_renforcement.map((axe) => (
                <span key={axe} className="text-xs font-semibold bg-[#E05017]/10 text-[#E05017] rounded-full px-2.5 py-1">
                  {axe}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Questionnaire */}
      {referentiel?.domaines.map((domaine) => (
        <div key={domaine.code} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <h2 className="font-bold text-gray-900 mb-3">{domaine.libelle}</h2>
          <div className="space-y-3">
            {domaine.questions.map((question) => (
              <div key={question.code} className="border-b border-gray-100 last:border-0 pb-3 last:pb-0">
                <p className="text-sm text-gray-800 mb-2">{question.libelle}</p>
                <div className="flex flex-wrap gap-2">
                  {referentiel.echelle.map((echelon) => (
                    <button
                      key={echelon.valeur}
                      type="button"
                      onClick={() =>
                        setReponses((prev) => {
                          const suivant = { ...prev };
                          if (suivant[question.code] === echelon.valeur) delete suivant[question.code];
                          else suivant[question.code] = echelon.valeur;
                          return suivant;
                        })
                      }
                      title={echelon.detail}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        reponses[question.code] === echelon.valeur
                          ? "bg-[#2a591d] text-white border-[#2a591d]"
                          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      {echelon.valeur} · {echelon.libelle}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Commentaire et recommandations */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4 space-y-3">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Observations de l&apos;évaluateur</label>
          <textarea
            rows={3}
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            placeholder="Contexte du diagnostic, pièces consultées, personnes rencontrées…"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Recommandations</label>
          <textarea
            rows={3}
            value={recommandations}
            onChange={(e) => setRecommandations(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            placeholder="Actions de renforcement proposées, échéances…"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-8">
        <button
          type="button"
          onClick={() => enregistrer("brouillon")}
          disabled={enregistrement}
          className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {enregistrement ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Enregistrer le brouillon
        </button>
        <button
          type="button"
          onClick={() => enregistrer("validee")}
          disabled={enregistrement}
          className="inline-flex items-center gap-2 px-5 py-2 bg-[#2a591d] text-white rounded-lg text-sm font-bold hover:bg-[#3d7a28] disabled:opacity-50"
        >
          <ClipboardCheck className="w-4 h-4" />
          Valider le diagnostic
        </button>
        {evaluationId && (
          <button type="button" onClick={nouvelle} className="text-sm text-gray-600 hover:underline">
            Démarrer un nouveau diagnostic
          </button>
        )}
        {message && <span className="text-sm text-green-700">{message}</span>}
        {erreur && <span className="text-sm text-red-600">{erreur}</span>}
      </div>

      {/* Diagnostics précédents */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center gap-2 mb-3">
          <History className="w-5 h-5 text-gray-500" />
          <h2 className="font-bold text-gray-900">Diagnostics précédents</h2>
        </div>
        {evaluations.length === 0 ? (
          <p className="text-sm text-gray-500">Aucun diagnostic enregistré pour cette OSC.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {evaluations.map((evaluation) => (
              <li key={evaluation.id} className="py-3 flex flex-wrap items-center gap-3 text-sm">
                <span className="font-semibold text-gray-900">{dateCourte(evaluation.date_evaluation || evaluation.created_at)}</span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: `${evaluation.restitution.niveau.hex}1a`, color: evaluation.restitution.niveau.hex }}
                >
                  {evaluation.restitution.niveau.libelle}
                </span>
                <span className="text-gray-700">
                  {evaluation.restitution.score} / {evaluation.restitution.maximum || evaluation.restitution.maximum_theorique}
                  {" · "}{evaluation.restitution.pourcentage} %
                </span>
                <span className={`text-xs font-semibold ${evaluation.statut === "validee" ? "text-green-700" : "text-amber-600"}`}>
                  {evaluation.statut === "validee" ? "Validé" : "Brouillon"}
                </span>
                {evaluation.evaluateur_nom && (
                  <span className="text-xs text-gray-400">par {evaluation.evaluateur_nom}</span>
                )}
                <span className="ml-auto flex items-center gap-2">
                  <button onClick={() => reprendre(evaluation)} className="text-xs font-semibold text-[#2a591d] hover:underline">
                    Reprendre
                  </button>
                  <button onClick={() => supprimer(evaluation.id)} className="text-gray-400 hover:text-red-600" title="Supprimer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
