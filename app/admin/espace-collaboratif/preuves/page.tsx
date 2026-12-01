"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileCheck2, Search, Loader2, ChevronLeft, ChevronRight, X, Download,
  Trash2, Calendar, Building2, Image as ImageIcon,
} from "lucide-react";
import { fetchWithAuth } from "@/lib/auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TAILLE_PAGE = 25;

interface Preuve {
  id: number;
  task_force_id: number | null;
  task_force_nom: string | null;
  titre: string;
  date_action: string | null;
  thematique: string | null;
  objectif: string | null;
  nature: string | null;
  groupe_thematique: string | null;
  document_url: string | null;
  document_nom: string | null;
  photos_urls: string[];
  observations: string | null;
  perspectives: string | null;
  auteur_nom: string | null;
  auteur_osc: string | null;
  created_at: string;
}

interface TaskForceMini {
  id: number;
  nom: string;
}

function formatDate(valeur?: string | null): string {
  if (!valeur) return "—";
  return new Date(valeur).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export default function PreuvesPage() {
  const [items, setItems] = useState<Preuve[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [taskForces, setTaskForces] = useState<TaskForceMini[]>([]);
  const [selection, setSelection] = useState<Preuve | null>(null);

  const [taskForceId, setTaskForceId] = useState("");
  const [gt, setGt] = useState("");
  const [depuis, setDepuis] = useState("");
  const [jusquA, setJusquA] = useState("");
  const [recherche, setRecherche] = useState("");
  const [rechercheSaisie, setRechercheSaisie] = useState("");

  const charger = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), size: String(TAILLE_PAGE) });
      if (taskForceId) params.set("task_force_id", taskForceId);
      if (gt.trim()) params.set("groupe_thematique", gt.trim());
      if (depuis) params.set("depuis", depuis);
      if (jusquA) params.set("jusqu_a", jusquA);
      if (recherche) params.set("search", recherche);
      const res = await fetchWithAuth(`${API_BASE}/api/v1/forum/task-forces/preuves?${params}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items);
        setTotal(data.total);
        setPages(data.pages);
      }
    } finally {
      setLoading(false);
    }
  }, [page, taskForceId, gt, depuis, jusquA, recherche]);

  useEffect(() => { charger(); }, [charger]);

  useEffect(() => {
    fetchWithAuth(`${API_BASE}/api/v1/forum/task-forces?include_inactive=true`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: TaskForceMini[]) => Array.isArray(data) && setTaskForces(data))
      .catch(() => {});
  }, []);

  async function supprimer(preuve: Preuve) {
    if (!confirm(`Supprimer « ${preuve.titre} » ? Le document et les photos seront effacés.`)) return;
    const res = await fetchWithAuth(`${API_BASE}/api/v1/forum/task-forces/preuves/${preuve.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSelection(null);
      await charger();
    }
  }

  const filtresActifs = taskForceId || gt || depuis || jusquA || recherche;

  return (
    <div className="p-4 sm:p-6 font-poppins">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-[#2A591D]/10 rounded-xl flex items-center justify-center flex-shrink-0">
          <FileCheck2 className="w-5 h-5 text-[#2A591D]" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Archivage des preuves</h1>
          <p className="text-sm text-gray-500">
            {total.toLocaleString("fr-FR")} preuve(s) déposée(s) par les taskforces
          </p>
        </div>
      </div>

      {/* Filtres */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" value={rechercheSaisie}
              onChange={(e) => setRechercheSaisie(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { setRecherche(rechercheSaisie); setPage(1); } }}
              placeholder="Rechercher (titre, objectif, observations, OSC)…"
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#2A591D]" />
          </div>
          <button onClick={() => { setRecherche(rechercheSaisie); setPage(1); }}
            className="px-4 py-2 bg-[#2A591D] text-white text-sm font-semibold rounded-xl hover:bg-[#244a17]">
            Rechercher
          </button>
          {filtresActifs && (
            <button onClick={() => {
              setTaskForceId(""); setGt(""); setDepuis(""); setJusquA("");
              setRecherche(""); setRechercheSaisie(""); setPage(1);
            }}
              className="inline-flex items-center gap-1 px-4 py-2 border border-gray-200 text-sm rounded-xl hover:bg-gray-50">
              <X className="w-4 h-4" /> Effacer
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-gray-600">
            Taskforce
            <select value={taskForceId} onChange={(e) => { setTaskForceId(e.target.value); setPage(1); }}
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal">
              <option value="">Toutes</option>
              {taskForces.map((tf) => <option key={tf.id} value={String(tf.id)}>{tf.nom}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Groupe thématique
            <input type="text" value={gt} onChange={(e) => { setGt(e.target.value); setPage(1); }}
              placeholder="GT1, GT2…"
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Du
            <input type="date" value={depuis} onChange={(e) => { setDepuis(e.target.value); setPage(1); }}
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Au
            <input type="date" value={jusquA} onChange={(e) => { setJusquA(e.target.value); setPage(1); }}
              className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal" />
          </label>
        </div>
      </div>

      {/* Liste */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#2A591D]" /></div>
        ) : items.length === 0 ? (
          <div className="text-center py-16 text-sm text-gray-500">Aucune preuve ne correspond à ces critères.</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {items.map((p) => (
              <button key={p.id} onClick={() => setSelection(p)}
                className="w-full text-left p-4 hover:bg-gray-50 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{p.titre}</p>
                    <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(p.date_action)}</span>
                      {p.task_force_nom && <span>{p.task_force_nom}</span>}
                      {p.groupe_thematique && <span>{p.groupe_thematique}</span>}
                      {p.nature && <span>{p.nature}</span>}
                    </p>
                    {p.auteur_osc && (
                      <p className="text-xs text-gray-400 inline-flex items-center gap-1 mt-0.5">
                        <Building2 className="w-3 h-3" /> {p.auteur_osc}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-400 flex-shrink-0">
                    {p.document_url && <Download className="w-4 h-4" />}
                    {p.photos_urls.length > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <ImageIcon className="w-4 h-4" /> {p.photos_urls.length}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">Page {page} sur {pages}</p>
          <div className="flex gap-2">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
              className="p-2 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages}
              className="p-2 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Fiche détaillée */}
      {selection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between p-5 border-b border-gray-100 sticky top-0 bg-white">
              <div>
                <h2 className="font-bold text-gray-900">{selection.titre}</h2>
                <p className="text-xs text-gray-500">
                  {formatDate(selection.date_action)}
                  {selection.task_force_nom ? ` · ${selection.task_force_nom}` : ""}
                </p>
              </div>
              <button onClick={() => setSelection(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                {([
                  ["Thématique", selection.thematique],
                  ["Groupe thématique", selection.groupe_thematique],
                  ["Nature", selection.nature],
                  ["Déposée par", [selection.auteur_nom, selection.auteur_osc].filter(Boolean).join(" — ")],
                ] as const).map(([libelle, valeur]) => (
                  <div key={libelle}>
                    <p className="text-xs text-gray-500">{libelle}</p>
                    <p className="text-gray-900">{valeur || "—"}</p>
                  </div>
                ))}
              </div>

              {([
                ["Objectif de l'action", selection.objectif],
                ["Observations", selection.observations],
                ["Perspectives", selection.perspectives],
              ] as const).map(([libelle, valeur]) => valeur ? (
                <div key={libelle}>
                  <p className="text-xs text-gray-500 mb-1">{libelle}</p>
                  <p className="text-gray-800 bg-gray-50 rounded-lg p-3 whitespace-pre-wrap leading-relaxed">{valeur}</p>
                </div>
              ) : null)}

              {selection.document_url && (
                <a href={selection.document_url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#2A591D] text-white rounded-xl text-sm font-semibold hover:bg-[#244a17]">
                  <Download className="w-4 h-4" /> {selection.document_nom || "Télécharger le document"}
                </a>
              )}

              {selection.photos_urls.length > 0 && (
                <div>
                  <p className="text-xs text-gray-500 mb-2">Photos ({selection.photos_urls.length})</p>
                  <div className="grid grid-cols-3 gap-2">
                    {selection.photos_urls.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noopener noreferrer"
                        className="block border border-gray-200 rounded-lg overflow-hidden hover:opacity-90">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Photo ${i + 1}`} className="w-full h-24 object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between p-5 border-t border-gray-100">
              <button onClick={() => supprimer(selection)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl text-sm font-semibold hover:bg-red-100">
                <Trash2 className="w-4 h-4" /> Supprimer
              </button>
              <button onClick={() => setSelection(null)}
                className="px-4 py-2 bg-gray-100 rounded-xl text-sm font-semibold">Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
