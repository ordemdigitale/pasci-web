"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { fetchAllCrasc, fetchAllOsc, createEvenement } from "@/lib/fetch-crasc";
import { getToken } from "@/lib/auth";
import { useAuth } from "@/contexts/AuthContext";
import { ICrasc } from "@/types/api.types";
import {
  CalendarDays,
  ArrowLeft,
  Check,
  Loader2,
  AlertCircle,
  MapPin,
  Clock,
  FileText,
  Building2,
  ChevronDown,
} from "lucide-react";

type EventStatus = "realise" | "en_cours" | "non_realise";

const EVENT_STATUS_OPTIONS: { value: EventStatus; label: string }[] = [
  { value: "realise", label: "Réalisé" },
  { value: "en_cours", label: "En cours" },
  { value: "non_realise", label: "Non réalisé" },
];

function AjouterEvenementForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const isCrascAdmin = !!currentUser?.is_staff && !currentUser?.is_superuser && !!currentUser?.crasc_id;
  const preselectedCrascId = isCrascAdmin
    ? String(currentUser!.crasc_id)
    : searchParams.get("crasc_id") || "";

  const [crascs, setCrascs] = useState<ICrasc[]>([]);
  // OSC dont l'événement annonce l'activité : alimente son score de dynamisme
  const [oscs, setOscs] = useState<{ id: number; name: string }[]>([]);
  const [rechercheOsc, setRechercheOsc] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: "",
    description: "",
    date_debut: "",
    date_fin: "",
    lieu: "",
    statut: "en_cours" as EventStatus,
    crasc_id: preselectedCrascId,
    osc_id: "",
  });

  useEffect(() => {
    if (!isCrascAdmin) {
      fetchAllCrasc().then(setCrascs).catch(console.error);
    }
  }, [isCrascAdmin]);

  // L'annuaire compte des milliers d'OSC : on en charge une page, affinée par
  // la recherche. L'API plafonne `size` à 100.
  useEffect(() => {
    const t = window.setTimeout(() => {
      fetchAllOsc(1, 100, { backOffice: true, search: rechercheOsc.trim() || undefined })
        .then((page) => setOscs(page.items.map((o) => ({ id: Number(o.id), name: o.name }))))
        .catch(() => {
          /* le rattachement reste facultatif */
        });
    }, 300);
    return () => window.clearTimeout(t);
  }, [rechercheOsc]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    if (e.target.name === "statut") {
      setForm((prev) => ({ ...prev, statut: e.target.value as EventStatus }));
      return;
    }
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return setError("Le titre est obligatoire.");
    if (!form.date_debut) return setError("La date de début est obligatoire.");

    const token = getToken();
    if (!token) return setError("Vous devez être connecté pour ajouter un événement.");

    setLoading(true);
    setError(null);
    try {
      await createEvenement(
        {
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          date_debut: new Date(form.date_debut).toISOString(),
          date_fin: form.date_fin ? new Date(form.date_fin).toISOString() : undefined,
          lieu: form.lieu.trim() || undefined,
          statut: form.statut,
          crasc_id: form.crasc_id ? parseInt(form.crasc_id) : undefined,
          osc_id: form.osc_id ? parseInt(form.osc_id) : undefined,
        },
        token
      );
      setSuccess("Événement ajouté avec succès !");
      setTimeout(() => router.push("/admin/gestion-des-crasc/agenda"), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto py-8 px-4 font-poppins">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#2A591D] to-[#3d7a28] rounded-2xl p-8 mb-8 text-white shadow-xl">
        <div className="flex items-center gap-4 mb-4">
          <div className="p-3 bg-white/20 rounded-xl">
            <CalendarDays className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Ajouter un événement</h1>
            <p className="text-white/80 mt-1">Créez un événement dans l&apos;agenda du CRASC</p>
          </div>
        </div>
        <Link
          href="/admin/gestion-des-crasc/agenda"
          className="inline-flex items-center gap-2 text-sm text-white/90 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour à l&apos;agenda
        </Link>
      </div>

      {success && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3">
          <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
          <p className="text-green-800 font-medium">{success}</p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <p className="text-red-800">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Informations de base */}
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100">
            <FileText className="w-5 h-5 text-[#2A591D]" />
            <h2 className="text-xl font-bold text-gray-900">Informations</h2>
          </div>

          {/* Titre */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Titre <span className="text-red-500">*</span>
            </label>
            <input
              name="title"
              type="text"
              value={form.title}
              onChange={handleChange}
              placeholder="Ex: Assemblée générale annuelle"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              placeholder="Décrivez brièvement l'événement..."
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all resize-none"
            />
          </div>

          <div className="mt-4">
            <label className="block text-sm font-semibold text-gray-700 mb-2">Statut</label>
            <div className="relative">
              <select
                name="statut"
                value={form.statut}
                onChange={handleChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent appearance-none transition-all"
              >
                {EVENT_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Dates */}
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100">
            <Clock className="w-5 h-5 text-[#2A591D]" />
            <h2 className="text-xl font-bold text-gray-900">Date &amp; Heure</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Début <span className="text-red-500">*</span>
              </label>
              <input
                name="date_debut"
                type="datetime-local"
                value={form.date_debut}
                onChange={handleChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Fin (optionnel)</label>
              <input
                name="date_fin"
                type="datetime-local"
                value={form.date_fin}
                onChange={handleChange}
                min={form.date_debut}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
              />
            </div>
          </div>
        </div>

        {/* Lieu & CRASC */}
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100">
            <MapPin className="w-5 h-5 text-[#2A591D]" />
            <h2 className="text-xl font-bold text-gray-900">Lieu &amp; Association</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Lieu</label>
              <input
                name="lieu"
                type="text"
                value={form.lieu}
                onChange={handleChange}
                placeholder="Ex: Salle de conférence, Abidjan"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">OSC concernée (facultatif)</label>
              <input
                type="search"
                value={rechercheOsc}
                onChange={(e) => setRechercheOsc(e.target.value)}
                placeholder="Rechercher une OSC par nom…"
                className="w-full mb-2 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
              />
              <select
                name="osc_id"
                value={form.osc_id}
                onChange={handleChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent transition-all"
              >
                <option value="">Aucune</option>
                {oscs.map((o) => <option key={o.id} value={String(o.id)}>{o.name}</option>)}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Rattacher l&apos;événement à une OSC le compte dans son score de dynamisme.
              </p>
            </div>

            {!isCrascAdmin && (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  <Building2 className="inline w-4 h-4 mr-1" />
                  CRASC associé
                </label>
                <div className="relative">
                  <select
                    name="crasc_id"
                    value={form.crasc_id}
                    onChange={handleChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2A591D] focus:border-transparent appearance-none transition-all"
                  >
                    <option value="">Sélectionnez un CRASC</option>
                    {crascs.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-8 py-3 bg-gradient-to-r from-[#2A591D] to-[#3d7a28] text-white rounded-lg hover:shadow-lg transition-all font-semibold disabled:opacity-50 flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Enregistrement...
              </>
            ) : (
              <>
                <Check className="w-5 h-5" />
                Ajouter l&apos;événement
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AjouterEvenementPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-[#2A591D]" /></div>}>
      <AjouterEvenementForm />
    </Suspense>
  );
}
