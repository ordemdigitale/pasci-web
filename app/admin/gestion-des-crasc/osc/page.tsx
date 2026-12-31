"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ImageWithFallback } from "@/lib/imageWithFallback";
import { ChevronLeft, ChevronRight, Search, Loader2, Eye, Edit3, EyeOff, Download } from "lucide-react";
import { getToken } from "@/lib/auth";
import { useAuth } from "@/contexts/AuthContext";
import OscEvaluationBadge from "@/components/osc/OscEvaluationBadge";
import { GROUPES_TRI_OSC, libelleChampTri, valeurChamp } from "@/lib/osc-tri";
import { CATEGORIE_OPTIONS, useOscFiltres } from "@/lib/osc-filtres";
import { domainesUniques, useDomainesPrioritaires } from "@/lib/osc-domaines";
import OscEtiquettes from "@/components/osc/OscEtiquettes";
import RechercheAvanceeOsc, { ajouterFiltresAvances, FILTRES_AVANCES_VIDES, type CleFiltreAvance, type FiltresAvances } from "@/components/osc/RechercheAvanceeOsc";

// Critères déjà proposés par les filtres de la page : masqués dans la recherche avancée
const CRITERES_DEJA_FILTRES: CleFiltreAvance[] = ["type_document_formalisation", "has_document_formalisation", "faitiere", "categorie", "domaine_activite"];

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const PAGE_SIZE = 25;

const FORMALISATION_OPTIONS = [
  { value: "statuts_reglement", label: "Statut et règlement intérieur" },
  { value: "recepisse_depot", label: "Récépissé de dépôt" },
  { value: "recepisse_declaration", label: "Récépissé de déclaration" },
  { value: "agrement_decret", label: "Agrément / décret" },
  { value: "journal_officiel", label: "Déclaration Journal Officiel de la République de Côte d'Ivoire" },
];

// Tri : tous les champs du questionnaire (lib/osc-tri.ts)

const formalisationLabel = (value?: string | null) =>
  FORMALISATION_OPTIONS.find((option) => option.value === value)?.label || "—";

interface IOscType { id: number; name: string; }
interface ICrasc    { id: number; name: string; }
interface IOsc {
  id: number; slug: string; name: string;
  description?: string; thumbnail_url?: string;
  type?: IOscType; crasc?: ICrasc;
  ville?: string; email?: string; phone?: string;
  contact_president?: string | null; contact_osc?: string | null;
  contact_1?: string | null; contact_2?: string | null;
  type_document_formalisation?: string | null;
  document_formalisation_url?: string | null;
  score_autoevaluation?: number; couleur_autoevaluation?: string; couleur_autoevaluation_hex?: string;
  is_visible?: boolean;
  etiquettes?: string[];
  created_at?: string;
  updated_at?: string;
  [champ: string]: unknown;
}

/** « 6 oct. 2026 » — vide si la date n'est pas renseignée. */
const formatDate = (valeur?: string) => {
  if (!valeur) return "—";
  const date = new Date(valeur);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
};

export default function AdminOscPage() {
  const [oscs, setOscs]           = useState<IOsc[]>([]);
  const [total, setTotal]         = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage]           = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch]       = useState('');
  const [typeDocumentFormalisation, setTypeDocumentFormalisation] = useState("all");
  const [hasDocumentFormalisation, setHasDocumentFormalisation] = useState("all");
  const [sortBy, setSortBy] = useState("updated_at");
  const [sortOrder, setSortOrder] = useState("desc");
  // Recherche par thématique et étiquettes (OdF, OdJ, OPSH, faîtières)
  const [domaine, setDomaine] = useState("");
  const [categorie, setCategorie] = useState("");
  const [faitiere, setFaitiere] = useState("");
  const domainesPoles = useDomainesPrioritaires();
  const { domaines: domainesUtilises } = useOscFiltres();
  // Pôles + domaines réellement saisis, sans doublon d'écriture (« Éducation » / « education »)
  const domaines = domainesUniques([...domainesPoles.map((d) => d.value), ...domainesUtilises]);
  const [avances, setAvances] = useState<FiltresAvances>(FILTRES_AVANCES_VIDES);
  // Pôle de concertation : critère demandé pour trier avant d'exporter
  const [poleId, setPoleId] = useState("");
  const [poles, setPoles] = useState<{ id: number; name: string }[]>([]);
  const [exportEnCours, setExportEnCours] = useState(false);
  // Rédacteur CRASC : recherche et consultation seulement
  const { user } = useAuth();
  const peutModifier = !!(user?.is_staff || user?.is_superuser);
  const [loading, setLoading]     = useState(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Critères courants, repris à l'identique par l'export Excel
  const parametresFiltres = useCallback(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (typeDocumentFormalisation !== "all") {
      params.set("type_document_formalisation", typeDocumentFormalisation);
    }
    if (hasDocumentFormalisation !== "all") {
      params.set("has_document_formalisation", hasDocumentFormalisation === "with" ? "true" : "false");
    }
    if (domaine) params.set("domaine_activite", domaine);
    if (categorie) params.set("categorie", categorie);
    if (faitiere) params.set("faitiere", faitiere);
    if (poleId) params.set("pole_id", poleId);
    ajouterFiltresAvances(params, avances);
    params.set("sort_by", sortBy);
    params.set("sort_order", sortOrder);
    return params;
  }, [search, typeDocumentFormalisation, hasDocumentFormalisation, domaine, categorie, faitiere, poleId, avances, sortBy, sortOrder]);

  const exporterExcel = async () => {
    setExportEnCours(true);
    try {
      const params = parametresFiltres();
      const res = await fetch(`${API_BASE_URL}/api/v1/crasc/osc/export?${params}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) {
        alert("L'export n'a pas pu être généré.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `annuaire-osc-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportEnCours(false);
    }
  };

  const fetchOscs = useCallback(async () => {
    setLoading(true);
    try {
      const params = parametresFiltres();
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      const res  = await fetch(`${API_BASE_URL}/api/v1/crasc/osc?${params}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const data = await res.json();
      setOscs(data.items);
      setTotal(data.total);
      setTotalPages(data.pages);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, parametresFiltres]);

  useEffect(() => { fetchOscs(); }, [fetchOscs]);

  // Pôles de concertation, pour le filtre et l'export
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/v1/forum/poles`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const liste = Array.isArray(data) ? data : data?.items ?? [];
        setPoles(liste.map((p: { id: number; name: string }) => ({ id: p.id, name: p.name })));
      })
      .catch(() => {});
  }, []);

  const handleTogglePublish = async (osc: IOsc) => {
    setTogglingId(osc.id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/crasc/osc/${osc.slug}/visibility`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) {
        const updated = await res.json();
        setOscs(prev => prev.map(o => o.id === osc.id ? { ...o, is_visible: updated.is_visible } : o));
      }
    } finally {
      setTogglingId(null);
    }
  };

  const applySearch = () => { setSearch(searchInput); setPage(1); };
  // La colonne « Mise à jour » affiche la valeur du champ trié, pour voir l'ordre appliqué
  const afficherColonneTri = !["updated_at", "name"].includes(sortBy);
  const resetFilters = () => {
    setSearch('');
    setSearchInput('');
    setTypeDocumentFormalisation("all");
    setHasDocumentFormalisation("all");
    setSortBy("updated_at");
    setSortOrder("desc");
    setDomaine("");
    setCategorie("");
    setFaitiere("");
    setPoleId("");
    setAvances(FILTRES_AVANCES_VIDES);
    setPage(1);
  };

  const goToPage = (p: number) => {
    if (p < 1 || p > totalPages) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getPageNumbers = () => {
    const delta = 2;
    const pages: (number | '...')[] = [];
    const left  = Math.max(1, page - delta);
    const right = Math.min(totalPages, page + delta);
    if (left > 1) { pages.push(1); if (left > 2) pages.push('...'); }
    for (let i = left; i <= right; i++) pages.push(i);
    if (right < totalPages) { if (right < totalPages - 1) pages.push('...'); pages.push(totalPages); }
    return pages;
  };

  return (
    <div className="max-w-7xl mx-auto font-poppins bg-slate-50 min-h-screen p-8">

      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        {peutModifier ? (
          <Link href="/admin/gestion-des-crasc" className="text-sm text-blue-600 hover:underline">
            ← Gestion des CRASC
          </Link>
        ) : <span />}
        {peutModifier && <Link
          href="/admin/gestion-des-crasc/osc/ajouter-osc"
          className="px-4 py-2 bg-[#2A591D] text-white rounded-lg hover:bg-[#244a17] transition-colors"
        >
          Ajouter une OSC
        </Link>}
      </div>

      <h1 className="text-2xl font-bold text-gray-900 mb-2">Gestion des OSC</h1>
      <p className="text-gray-600 mb-6">
        {total} OSC au total
        {totalPages > 1 && ` — page ${page} / ${totalPages}`}
      </p>

      {/* Search and filters */}
      <div className="flex flex-col gap-3 mb-6 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher (nom, thématique, ville, OdF, OPSH, faîtière…)"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applySearch()}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
          />
        </div>
        <button
          onClick={applySearch}
          className="px-4 py-2 bg-[#2A591D] text-white text-sm rounded-lg hover:bg-[#244a17] transition-colors"
        >
          Rechercher
        </button>
        {(search || typeDocumentFormalisation !== "all" || hasDocumentFormalisation !== "all" || sortBy !== "updated_at" || sortOrder !== "desc" || domaine || categorie || faitiere || poleId || Object.values(avances).some(Boolean)) && (
          <button
            onClick={resetFilters}
            className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-100 transition-colors"
          >
            Effacer
          </button>
        )}
        {/* L'export reprend exactement les filtres et le tri affichés */}
        <button
          onClick={exporterExcel}
          disabled={exportEnCours}
          title="Exporter la sélection courante au format Excel"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#E05017] text-white text-sm font-semibold rounded-lg hover:bg-[#c7450f] disabled:opacity-50 transition-colors lg:ml-auto"
        >
          {exportEnCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Exporter en Excel
        </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-gray-600">
            Thématique (domaine prioritaire)
            <select
              value={domaine}
              onChange={(event) => { setDomaine(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="">Toutes les thématiques</option>
              {domaines.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Catégorie d&apos;organisation
            <select
              value={categorie}
              onChange={(event) => { setCategorie(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="">Toutes (OdF, OdJ, OPSH, mixtes)</option>
              {CATEGORIE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Pôle de concertation
            <select
              value={poleId}
              onChange={(event) => { setPoleId(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="">Tous les pôles</option>
              {poles.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Faîtière
            <select
              value={faitiere}
              onChange={(event) => { setFaitiere(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="">Toutes les organisations</option>
              <option value="true">Faîtières (réseau, fédération, plateforme, confédération)</option>
              <option value="false">Non faîtières</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-gray-600">
            Type de document de formalisation
            <select
              value={typeDocumentFormalisation}
              onChange={(event) => { setTypeDocumentFormalisation(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="all">Tous les types</option>
              {FORMALISATION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-gray-600">
            Justificatif
            <select
              value={hasDocumentFormalisation}
              onChange={(event) => { setHasDocumentFormalisation(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="all">Tous les justificatifs</option>
              <option value="with">Avec justificatif</option>
              <option value="without">Sans justificatif</option>
            </select>
          </label>

          <label className="text-xs font-semibold text-gray-600">
            Trier par
            <select
              value={sortBy}
              onChange={(event) => { setSortBy(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              {GROUPES_TRI_OSC.map(({ groupe, champs }) => (
                <optgroup key={groupe} label={groupe}>
                  {champs.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-gray-600">
            Ordre
            <select
              value={sortOrder}
              onChange={(event) => { setSortOrder(event.target.value); setPage(1); }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2A591D]"
            >
              <option value="asc">Ascendant</option>
              <option value="desc">Descendant</option>
            </select>
          </label>
        </div>

        <div className="mt-4">
          <RechercheAvanceeOsc
            valeur={avances}
            onChange={(v) => { setAvances(v); setPage(1); }}
            champsMasques={CRITERES_DEJA_FILTRES}
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Logo</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nom</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">CRASC</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ville</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Formalisation</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Contact</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {afficherColonneTri ? libelleChampTri(sortBy) : "Mise à jour"}
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-6 py-16 text-center">
                  <Loader2 className="w-8 h-8 text-[#2A591D] animate-spin mx-auto mb-2" />
                  <p className="text-sm text-gray-500">Chargement...</p>
                </td>
              </tr>
            ) : oscs.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-gray-500">
                  Aucune OSC trouvée.
                </td>
              </tr>
            ) : (
              oscs.map((osc) => (
                <tr key={osc.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-100">
                      <ImageWithFallback
                        src={osc.thumbnail_url || "/images/default-osc-logo.png"}
                        alt={osc.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-medium text-gray-900 max-w-xs">{osc.name}</div>
                      {osc.is_visible === false && (
                        <span className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 bg-orange-100 text-orange-600 rounded-full font-medium" title="Non publiée dans l'annuaire public">
                          Non publiée
                        </span>
                      )}
                    </div>
                    <OscEtiquettes etiquettes={osc.etiquettes} className="mt-1" />
                    <div className="mt-1">
                      <OscEvaluationBadge score={osc.score_autoevaluation} color={osc.couleur_autoevaluation} hex={osc.couleur_autoevaluation_hex} compact />
                    </div>
                    {osc.description && (
                      <div className="text-xs text-gray-500 truncate max-w-xs">{osc.description}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {osc.type?.name || "—"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {osc.crasc?.name || "—"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {osc.ville || "—"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">{formalisationLabel(osc.type_document_formalisation)}</div>
                    {osc.document_formalisation_url ? (
                      <a
                        href={osc.document_formalisation_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700 hover:underline"
                      >
                        Justificatif déposé
                      </a>
                    ) : (
                      <span className="mt-1 inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">
                        Sans justificatif
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs space-y-1 max-w-[220px]">
                      {osc.email && <div className="text-gray-600 truncate" title={osc.email}>📧 {osc.email}</div>}
                      {osc.contact_osc && <div className="text-gray-600 truncate" title="Contact de l'OSC">🏢 {osc.contact_osc}</div>}
                      {osc.contact_president && <div className="text-gray-600 truncate" title="Contact du/de la président(e)">👤 {osc.contact_president}</div>}
                      {osc.contact_1 && <div className="text-gray-600 truncate" title="Contact 1">📞 {osc.contact_1}</div>}
                      {osc.contact_2 && <div className="text-gray-600 truncate" title="Contact 2">📞 {osc.contact_2}</div>}
                      {osc.phone && <div className="text-gray-600 truncate" title={osc.phone}>☎️ {osc.phone}</div>}
                      {!osc.email && !osc.phone && !osc.contact_osc && !osc.contact_president && !osc.contact_1 && !osc.contact_2 && (
                        <span className="text-gray-400">Aucun contact</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {afficherColonneTri ? (
                      <div className="text-sm text-gray-900 max-w-[200px]">{valeurChamp(osc, sortBy)}</div>
                    ) : (
                      <>
                        <div className="text-sm text-gray-900 whitespace-nowrap">{formatDate(osc.updated_at)}</div>
                        <div className="text-xs text-gray-400 whitespace-nowrap">créée le {formatDate(osc.created_at)}</div>
                      </>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/gestion-des-crasc/osc/${osc.slug}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Voir
                      </Link>
                      {peutModifier && <Link
                        href={`/admin/gestion-des-crasc/osc/${osc.slug}/modifier`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Modifier
                      </Link>}
                      {peutModifier && <button
                        onClick={() => handleTogglePublish(osc)}
                        disabled={togglingId === osc.id}
                        title={osc.is_visible !== false ? "Dépublier" : "Publier"}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                          osc.is_visible !== false
                            ? "bg-gray-100 text-gray-600 hover:bg-gray-200"
                            : "bg-orange-50 text-orange-700 hover:bg-orange-100"
                        }`}
                      >
                        {osc.is_visible !== false
                          ? <><EyeOff className="w-3.5 h-3.5" />Dépublier</>
                          : <><Eye className="w-3.5 h-3.5" />Publier</>
                        }
                      </button>}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-6">
          <p className="text-sm text-gray-600">
            Affichage de <span className="font-semibold">{(page - 1) * PAGE_SIZE + 1}</span> à{" "}
            <span className="font-semibold">{Math.min(page * PAGE_SIZE, total)}</span> sur{" "}
            <span className="font-semibold">{total}</span> OSC
          </p>

          <div className="flex items-center gap-1">
            <button
              onClick={() => goToPage(page - 1)}
              disabled={page === 1}
              className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {getPageNumbers().map((p, i) =>
              p === '...' ? (
                <span key={`e-${i}`} className="px-2 text-gray-400 text-sm">…</span>
              ) : (
                <button
                  key={p}
                  onClick={() => goToPage(p as number)}
                  className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${
                    p === page
                      ? 'bg-[#2A591D] text-white'
                      : 'border border-gray-300 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {p}
                </button>
              )
            )}

            <button
              onClick={() => goToPage(page + 1)}
              disabled={page === totalPages}
              className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {total > 0 && (
        <div className="mt-6 text-sm text-gray-600 bg-white rounded-lg p-4 border border-gray-200">
          <p className="font-semibold mb-2">💡 Actions disponibles :</p>
          <ul className="list-disc list-inside space-y-1 text-xs">
            <li>Cliquez sur Afficher pour voir les détails d&apos;une OSC</li>
            {peutModifier && <li>Cliquez sur Modifier pour mettre à jour une OSC</li>}
            <li>Utilisez la barre de recherche et les filtres pour trier les OSC par formalisation</li>
            {peutModifier && <li>Utilisez Ajouter une OSC pour enregistrer une nouvelle organisation</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
