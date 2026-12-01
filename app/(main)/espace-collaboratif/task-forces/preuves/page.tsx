"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileCheck2, Loader2, CheckCircle, Upload, X, Image as ImageIcon } from "lucide-react";
import { fetchWithAuth, getStoredUser } from "@/lib/auth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const PHOTOS_MAX = 6;

interface TaskForceMini {
  id: number;
  nom: string;
  zone?: string | null;
}

const VIDE = {
  titre: "",
  task_force_id: "",
  date_action: "",
  thematique: "",
  objectif: "",
  nature: "",
  groupe_thematique: "",
  observations: "",
  perspectives: "",
};

export default function DeposerPreuvePage() {
  const [taskForces, setTaskForces] = useState<TaskForceMini[]>([]);
  const [valeurs, setValeurs] = useState({ ...VIDE });
  const [document, setDocument] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState(false);
  const connecte = !!getStoredUser();

  useEffect(() => {
    fetch(`${API_BASE}/api/v1/forum/task-forces`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setTaskForces(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const maj = (cle: keyof typeof VIDE, valeur: string) =>
    setValeurs((v) => ({ ...v, [cle]: valeur }));

  function ajouterPhotos(fichiers: FileList | null) {
    if (!fichiers) return;
    setPhotos((prev) => [...prev, ...Array.from(fichiers)].slice(0, PHOTOS_MAX));
  }

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!valeurs.titre.trim()) { setErreur("Le titre du document est obligatoire."); return; }

    setEnvoi(true);
    try {
      const fd = new FormData();
      Object.entries(valeurs).forEach(([cle, valeur]) => {
        if (valeur) fd.append(cle, valeur);
      });
      if (document) fd.append("document", document);
      photos.forEach((photo) => fd.append("photos", photo));

      const res = await fetchWithAuth(`${API_BASE}/api/v1/forum/task-forces/preuves`, {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        setSucces(true);
        setValeurs({ ...VIDE });
        setDocument(null);
        setPhotos([]);
      } else {
        const d = await res.json().catch(() => null);
        setErreur(typeof d?.detail === "string" ? d.detail : "Enregistrement impossible.");
      }
    } finally {
      setEnvoi(false);
    }
  }

  const CHAMP =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2a591d]";

  return (
    <section className="bg-white font-poppins min-h-screen">
      <div className="bg-[#f8f6f6] py-10 px-4">
        <div className="max-w-3xl mx-auto">
          <Link href="/espace-collaboratif/task-forces"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-3">
            <ArrowLeft className="w-4 h-4" /> Retour aux taskforces
          </Link>
          <h1 className="text-[#2a591d] font-bold text-3xl mb-2">Archivage des preuves</h1>
          <p className="text-gray-600">
            Consignez une action menée par votre taskforce : document justificatif, photos,
            objectif poursuivi et suites envisagées. Les preuves déposées sont consultées par
            l&apos;équipe PdoC.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-10">
        {!connecte ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center">
            <p className="font-bold text-amber-900 mb-1">Connexion requise</p>
            <p className="text-sm text-amber-800 mb-4">
              Le dépôt d&apos;une preuve est rattaché à son auteur : connectez-vous avec le
              compte de votre organisation.
            </p>
            <Link href="/auth/login"
              className="inline-block px-5 py-2 bg-[#2a591d] text-white rounded-lg text-sm font-bold">
              Se connecter
            </Link>
          </div>
        ) : succes ? (
          <div className="bg-green-50 border border-green-200 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <CheckCircle className="w-6 h-6 text-green-600" />
              <p className="font-bold text-green-900">Preuve archivée</p>
            </div>
            <p className="text-sm text-green-800 mb-4">
              Merci : votre contribution est enregistrée et visible par l&apos;équipe PdoC.
            </p>
            <button onClick={() => setSucces(false)}
              className="px-4 py-2 bg-[#2a591d] text-white rounded-lg text-sm font-bold">
              Déposer une autre preuve
            </button>
          </div>
        ) : (
          <form onSubmit={envoyer} className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Titre du document <span className="text-red-500">*</span>
                </label>
                <input required value={valeurs.titre} onChange={(e) => maj("titre", e.target.value)}
                  className={CHAMP} placeholder="Ex. : Compte rendu de l'atelier de plaidoyer" />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Taskforce</label>
                <select value={valeurs.task_force_id}
                  onChange={(e) => maj("task_force_id", e.target.value)} className={`${CHAMP} bg-white`}>
                  <option value="">-- Sélectionnez --</option>
                  {taskForces.map((tf) => (
                    <option key={tf.id} value={String(tf.id)}>{tf.nom}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Date</label>
                <input type="date" value={valeurs.date_action}
                  onChange={(e) => maj("date_action", e.target.value)} className={CHAMP} />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Thématique</label>
                <input value={valeurs.thematique} onChange={(e) => maj("thematique", e.target.value)}
                  className={CHAMP} placeholder="Ex. : Gouvernance locale" />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Groupe thématique (GT)</label>
                <input value={valeurs.groupe_thematique}
                  onChange={(e) => maj("groupe_thematique", e.target.value)}
                  className={CHAMP} placeholder="Ex. : GT1 Gouvernance" />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-1">Nature</label>
                <input value={valeurs.nature} onChange={(e) => maj("nature", e.target.value)}
                  className={CHAMP} placeholder="Ex. : atelier, campagne numérique, note de plaidoyer…" />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-gray-700 mb-1">Objectif de l&apos;action</label>
                <textarea rows={3} value={valeurs.objectif} onChange={(e) => maj("objectif", e.target.value)}
                  className={`${CHAMP} resize-y`} placeholder="Ce que l'action visait à obtenir" />
              </div>
            </div>

            {/* Pièces jointes */}
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Document</label>
                <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg text-sm cursor-pointer hover:bg-gray-50">
                  <Upload className="w-4 h-4 text-[#2a591d]" />
                  {document ? document.name : "PDF, Word ou image (10 Mo max)"}
                  <input type="file" className="hidden" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => setDocument(e.target.files?.[0] ?? null)} />
                </label>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Photos <span className="text-gray-400 font-normal">({photos.length}/{PHOTOS_MAX})</span>
                </label>
                <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg text-sm cursor-pointer hover:bg-gray-50">
                  <ImageIcon className="w-4 h-4 text-[#2a591d]" />
                  Ajouter des photos
                  <input type="file" multiple className="hidden" accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => { ajouterPhotos(e.target.files); e.target.value = ""; }} />
                </label>
                {photos.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {photos.map((photo, i) => (
                      <li key={i} className="flex items-center gap-2 text-xs text-gray-600">
                        <span className="truncate flex-1">{photo.name}</span>
                        <button type="button" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                          className="text-gray-400 hover:text-red-600">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Observations</label>
              <textarea rows={3} value={valeurs.observations}
                onChange={(e) => maj("observations", e.target.value)} className={`${CHAMP} resize-y`}
                placeholder="Ce qui a été constaté pendant l'action" />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Perspectives</label>
              <textarea rows={3} value={valeurs.perspectives}
                onChange={(e) => maj("perspectives", e.target.value)} className={`${CHAMP} resize-y`}
                placeholder="Les suites envisagées" />
            </div>

            {erreur && <p className="text-sm text-red-600">{erreur}</p>}

            <button type="submit" disabled={envoi}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#2a591d] text-white rounded-lg text-sm font-bold hover:bg-[#1e4215] disabled:opacity-50">
              {envoi ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
              Archiver la preuve
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
