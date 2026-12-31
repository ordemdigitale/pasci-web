"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchWithAuth } from "@/lib/auth";
import { CheckCircle, XCircle, Loader2, Newspaper, Briefcase, BookOpen, FolderOpen, AlertCircle, Eye, Building2, FileText, X } from "lucide-react";
import Link from "next/link";
import { lecteurVideo } from "@/lib/medias-accueil";
import { useAuth } from "@/contexts/AuthContext";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ItemEnAttente {
  id: number | string;
  slug: string;
  title?: string;
  nom?: string;
  created_at: string;
  type: "actualite" | "emploi" | "formation" | "projet" | "video" | "documentation" | "osc_modification" | "nouvelle_osc";
  url?: string; // vidéo CRASC : lien YouTube, Vimeo…
  changes?: Record<string, unknown>;
}

const TYPE_CONFIG = {
  actualite:  { label: "Actualité",       icon: Newspaper,  color: "text-blue-600",   bg: "bg-blue-50",  border: "border-blue-200", adminPath: "/admin/gestion-des-actualites", pathSuffix: "/modifier" },
  emploi:     { label: "Offre d'emploi",  icon: Briefcase,  color: "text-purple-600", bg: "bg-purple-50", border: "border-purple-200", adminPath: "/admin/emplois", pathSuffix: "/modifier" },
  formation:  { label: "Formation",       icon: BookOpen,   color: "text-green-600",  bg: "bg-green-50",  border: "border-green-200", adminPath: "/admin/formations", pathSuffix: "/modifier" },
  projet:     { label: "Offre de projet", icon: FolderOpen, color: "text-orange-600", bg: "bg-orange-50", border: "border-orange-200", adminPath: "/admin/projets", pathSuffix: "/modifier" },
  video:      { label: "Vidéo CRASC",     icon: CheckCircle, color: "text-teal-600",  bg: "bg-teal-50",  border: "border-teal-200",  adminPath: "/admin/gestion-des-crasc/videos", pathSuffix: "" },
  documentation: { label: "Ressource", icon: FileText, color: "text-indigo-600", bg: "bg-indigo-50", border: "border-indigo-200", adminPath: "/admin/ressources", pathSuffix: "/modifier" },
  osc_modification: { label: "Modification OSC", icon: Building2, color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", adminPath: "/admin/gestion-des-crasc/osc", pathSuffix: "" },
  nouvelle_osc: { label: "Nouvelle OSC", icon: Building2, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200", adminPath: "/admin/gestion-des-crasc/osc", pathSuffix: "" },
};

const FIELD_LABELS: Record<string, string> = {
  name: "Nom",
  sigle: "Sigle",
  description: "Description",
  thumbnail_path: "Logo / image",
  type_id: "Type d'OSC",
  email: "Email",
  phone: "Téléphone",
  contact_president: "Contact du/de la président(e)",
  contact_osc: "Contact de l'OSC",
  contact_1: "Contact 1",
  contact_2: "Contact 2",
  region_nom: "Région",
  departement: "Département",
  sous_prefecture: "Sous-préfecture",
  ville: "Ville",
  address: "Adresse",
  type_document_formalisation: "Type de document de formalisation",
  document_formalisation_path: "Justificatif de formalisation",
  existence_siege: "Existence d'un siège",
  manuel_procedures: "Manuel de procédures",
  plan_action: "Plan d'action",
  plan_action_document_path: "Preuve du plan d'action",
  rapports_annuels: "Rapports annuels",
  rapports_annuels_document_path: "Preuve des rapports annuels",
  adhesion_crasc_statut: "Adhésion au CRASC",
  adhesion_crasc_document_path: "Preuve d'adhésion au CRASC",
};

function fieldLabel(field: string) {
  return FIELD_LABELS[field] || field.replaceAll("_", " ");
}

function ApercuVideo({ url }: { url: string }) {
  const lecteur = lecteurVideo(url);
  return (
    <div className="basis-full">
      {lecteur?.type === "iframe" ? (
        <div className="aspect-video w-full max-w-2xl overflow-hidden rounded-lg bg-black">
          <iframe
            src={lecteur.src}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title="Aperçu de la vidéo"
          />
        </div>
      ) : lecteur?.type === "fichier" ? (
        <video src={lecteur.src} controls className="w-full max-w-2xl rounded-lg bg-black" />
      ) : null}
      <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block break-all text-xs text-blue-600 hover:underline">
        {url}
      </a>
    </div>
  );
}

interface MotifRejet {
  code: string;
  libelle: string;
}

export default function AdminModerationPage() {
  const { user } = useAuth();
  // Le point focal (rédacteur CRASC) peut rejeter un article de son CRASC ;
  // la mise en ligne reste au CRASC.
  const peutPublier = !!(user?.is_staff || user?.is_superuser);
  const [items, setItems] = useState<ItemEnAttente[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  // Rejet d'un article : motifs cochés par le point focal
  const [motifsRejet, setMotifsRejet] = useState<MotifRejet[]>([]);
  const [itemARejeter, setItemARejeter] = useState<ItemEnAttente | null>(null);
  const [motifsCoches, setMotifsCoches] = useState<string[]>([]);
  const [precisionRejet, setPrecisionRejet] = useState("");
  const [videoOuverte, setVideoOuverte] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [newsRes, jobsRes, formRes, projRes, videoRes, docRes, oscRes, newOscRes] = await Promise.allSettled([
        fetchWithAuth(`${API_BASE}/api/v1/news/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/jobs/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/formations/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/offre-projets/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/crasc/video/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/documentation/admin/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/crasc/osc-modification-requests/en-attente`),
        fetchWithAuth(`${API_BASE}/api/v1/crasc/osc/admin/en-attente`),
      ]);

      const parse = async (r: PromiseSettledResult<Response>, type: ItemEnAttente["type"]) => {
        if (r.status !== "fulfilled" || !r.value.ok) return [];
        const data = await r.value.json();
        return (Array.isArray(data) ? data : []).map((d: Record<string, unknown>) => ({
          id: d.id as number | string,
          slug: (d.osc_slug as string) || (d.slug as string) || String(d.id),
          title: (d.osc_name as string) || (d.title as string) || (d.nom as string) || (d.titre as string),
          created_at: d.created_at as string,
          type,
          changes: d.changes as Record<string, unknown> | undefined,
          url: d.url as string | undefined,
        }));
      };

      const all = [
        ...(await parse(newsRes, "actualite")),
        ...(await parse(jobsRes, "emploi")),
        ...(await parse(formRes, "formation")),
        ...(await parse(projRes, "projet")),
        ...(await parse(videoRes, "video")),
        ...(await parse(docRes, "documentation")),
        ...(await parse(oscRes, "osc_modification")).map((item) => ({
          ...item,
          slug: item.slug,
          title: item.title ? `Modification de ${item.title}` : "Modification OSC",
        })),
        ...(await parse(newOscRes, "nouvelle_osc")).map((item) => ({
          ...item,
          title: item.title ? `Nouvelle OSC : ${item.title}` : "Nouvelle OSC",
        })),
      ];

      all.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      setItems(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Motifs de rejet d'un article, cochés par le point focal (référentiel API)
  useEffect(() => {
    fetchWithAuth(`${API_BASE}/api/v1/news/motifs-rejet`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MotifRejet[]) => Array.isArray(data) && setMotifsRejet(data))
      .catch(() => {});
  }, []);

  function basculerMotif(code: string) {
    setMotifsCoches((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function handleAction(
    item: ItemEnAttente,
    action: "publie" | "rejete",
    motifs: string[] = [],
    precision = ""
  ) {
    const key = `${item.type}-${item.slug}`;
    // Une actualité rejetée part par email au rédacteur avec les motifs cochés
    if (item.type === "actualite" && action === "rejete" && motifs.length === 0 && !precision.trim()) {
      setItemARejeter(item);
      setMotifsCoches([]);
      setPrecisionRejet("");
      return;
    }
    setActionId(key);
    try {
      const urlMap: Record<ItemEnAttente["type"], string> = {
        actualite: `${API_BASE}/api/v1/news/${item.slug}/valider?action=${action}`,
        emploi:    `${API_BASE}/api/v1/jobs/${item.slug}/valider?action=${action}`,
        formation: `${API_BASE}/api/v1/formations/${item.slug}/valider?action=${action}`,
        projet:    `${API_BASE}/api/v1/offre-projets/${item.slug}/valider?action=${action}`,
        video:     `${API_BASE}/api/v1/crasc/video/${item.id}/valider?action=${action}`,
        documentation: `${API_BASE}/api/v1/documentation/${item.slug}/valider?action=${action}`,
        osc_modification: `${API_BASE}/api/v1/crasc/osc-modification-requests/${item.id}/review?action=${action === "publie" ? "approuvee" : "rejetee"}`,
        nouvelle_osc: `${API_BASE}/api/v1/crasc/osc/${item.slug}/valider?action=${action}`,
      };
      let url = urlMap[item.type];
      if (motifs.length > 0) url += `&motifs=${encodeURIComponent(motifs.join(","))}`;
      if (precision.trim()) url += `&motif=${encodeURIComponent(precision.trim())}`;
      const res = await fetchWithAuth(url, { method: "PATCH" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        window.alert(typeof data.detail === "string" ? data.detail : "L'action n'a pas pu être enregistrée.");
        return;
      }
      setItems((prev) => prev.filter((i) => !(i.id === item.id && i.type === item.type)));
      setItemARejeter(null);
    } finally {
      setActionId(null);
    }
  }

  const total = items.length;

  return (
    <div className="p-6">
      <div className="max-w-4xl mx-auto">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-[#E05017]" /> Modération
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {total === 0
              ? "Aucun contenu en attente de validation."
              : `${total} élément${total > 1 ? "s" : ""} en attente de validation`}
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-[#E05017]" />
          </div>
        ) : total === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <CheckCircle className="w-14 h-14 mx-auto mb-3 text-green-400" />
            <p className="font-semibold text-gray-600">Tout est à jour !</p>
            <p className="text-sm mt-1">Aucun contenu soumis par les rédacteurs.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const cfg = TYPE_CONFIG[item.type];
              const Icon = cfg.icon;
              const key = `${item.type}-${item.slug}`;
              const busy = actionId === key;

              return (
                <div
                  key={key}
                  className={`flex flex-wrap items-center gap-4 bg-white border ${cfg.border} rounded-xl px-5 py-4 shadow-sm`}
                >
                  {/* Icône type */}
                  <div className={`${cfg.bg} rounded-lg p-2 flex-shrink-0`}>
                    <Icon className={`w-5 h-5 ${cfg.color}`} />
                  </div>

                  {/* Infos */}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{item.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.color} mr-2`}>
                        {cfg.label}
                      </span>
                      Soumis le {new Date(item.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                    </p>
                    {item.type === "osc_modification" && item.changes && (
                      <div className="text-xs text-gray-500 mt-1">
                        <p>
                          {Object.keys(item.changes).length} champ{Object.keys(item.changes).length > 1 ? "s" : ""} soumis à validation
                        </p>
                        <p className="truncate">
                          {Object.keys(item.changes).slice(0, 6).map(fieldLabel).join(", ")}
                          {Object.keys(item.changes).length > 6 ? "..." : ""}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {item.type === "video" ? (
                      <button
                        type="button"
                        onClick={() => setVideoOuverte(videoOuverte === key ? null : key)}
                        disabled={!item.url}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 border border-gray-200 text-sm font-semibold rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-colors"
                        title="Visionner la vidéo"
                      >
                        <Eye className="w-4 h-4" />
                        {videoOuverte === key ? "Masquer" : "Voir"}
                      </button>
                    ) : item.slug && (
                      <Link
                        href={`${cfg.adminPath}/${item.slug}${cfg.pathSuffix}`}
                        target="_blank"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 border border-gray-200 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors"
                        title="Ouvrir le contenu"
                      >
                        <Eye className="w-4 h-4" />
                        Voir
                      </Link>
                    )}
                    {peutPublier && (
                      <button
                        onClick={() => handleAction(item, "publie")}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                      >
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        Approuver
                      </button>
                    )}
                    <button
                      onClick={() => handleAction(item, "rejete")}
                      disabled={busy}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 border border-red-200 text-sm font-semibold rounded-lg hover:bg-red-100 disabled:opacity-50 transition-colors"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                      Rejeter
                    </button>
                  </div>

                  {/* Vidéo CRASC : visionnage sur place (pas de page de détail) */}
                  {item.type === "video" && videoOuverte === key && item.url && (
                    <ApercuVideo url={item.url} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rejet d'un article : le point focal coche les motifs, transmis au rédacteur */}
      {itemARejeter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between p-5 border-b border-gray-100">
              <div>
                <h2 className="font-bold text-gray-900">Motifs du rejet</h2>
                <p className="text-sm text-gray-500 line-clamp-1">{itemARejeter.title}</p>
              </div>
              <button onClick={() => setItemARejeter(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-2">
              <p className="text-xs text-gray-500 mb-2">
                Cochez un ou plusieurs motifs. L&apos;article et les motifs seront envoyés par email à son rédacteur.
              </p>
              {motifsRejet.map((motif) => (
                <label
                  key={motif.code}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    motifsCoches.includes(motif.code) ? "border-[#E05017] bg-[#E05017]/5" : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={motifsCoches.includes(motif.code)}
                    onChange={() => basculerMotif(motif.code)}
                    className="mt-0.5 accent-[#E05017]"
                  />
                  <span className="text-sm text-gray-900">{motif.libelle}</span>
                </label>
              ))}

              {motifsCoches.includes("autre") && (
                <textarea
                  value={precisionRejet}
                  onChange={(e) => setPrecisionRejet(e.target.value)}
                  rows={3}
                  placeholder="Précisez le motif…"
                  className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E05017] resize-y"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 p-5 border-t border-gray-100">
              <button
                onClick={() => setItemARejeter(null)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={() => handleAction(itemARejeter, "rejete", motifsCoches, precisionRejet)}
                disabled={
                  motifsCoches.length === 0 ||
                  (motifsCoches.includes("autre") && !precisionRejet.trim()) ||
                  actionId !== null
                }
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-xl hover:bg-red-700 disabled:opacity-40 transition-colors"
              >
                {actionId ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                Rejeter l&apos;article
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
