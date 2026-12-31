"use client";

import { useState, useEffect } from "react";
import { X, Loader2, User, Mail, Lock, Shield, Building2 } from "lucide-react";
import { userService, CreateUserData } from "@/lib/services/user.service";
import { ICrasc, IPoleConcertation } from "@/types/api.types";
import { API_ENDPOINTS } from "@/lib/api-config";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { fetchAllCrasc } from "@/lib/fetch-crasc";

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AddUserModal({ isOpen, onClose, onSuccess }: AddUserModalProps) {
  const { user: currentUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [crascs, setCrascs] = useState<ICrasc[]>([]);
  const [formData, setFormData] = useState<CreateUserData>({
    email: "",
    username: "",
    password: "",
    first_name: "",
    last_name: "",
  });
  const [permissions, setPermissions] = useState({
    is_staff: false,
    is_superuser: false,
    is_redacteur: false,
    crasc_id: null as number | null,
    // Expert : anime les discussions des pôles qui lui sont confiés
    is_expert: false,
    expert_pole_ids: [] as number[],
    is_bailleur: false,
    bailleur_pole_ids: [] as number[],
  });
  const [poles, setPoles] = useState<IPoleConcertation[]>([]);

  useEffect(() => {
    if (isOpen) {
      fetchAllCrasc().then(setCrascs).catch(() => {});
      fetch(API_ENDPOINTS.forum.poles)
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => setPoles(Array.isArray(data) ? data : data?.items ?? []))
        .catch(() => {});
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email || !formData.password) {
      toast.error("L'email et le mot de passe sont requis");
      return;
    }

    if (formData.password.length < 8) {
      toast.error("Le mot de passe doit contenir au moins 8 caractères");
      return;
    }

    if ((permissions.is_staff || permissions.is_redacteur) && !permissions.crasc_id) {
      toast.error("Veuillez sélectionner un CRASC pour cet utilisateur");
      return;
    }

    if (permissions.is_expert && permissions.expert_pole_ids.length === 0) {
      toast.error("Sélectionnez au moins un pôle que cet expert animera");
      return;
    }

    if (permissions.is_bailleur && permissions.bailleur_pole_ids.length === 0) {
      toast.error("Sélectionnez au moins un pôle que ce bailleur suivra");
      return;
    }

    setLoading(true);
    try {
      const newUser = await userService.createUser(formData);

      if (
        currentUser?.is_staff &&
        (permissions.is_staff || permissions.is_superuser || permissions.is_redacteur ||
          permissions.is_expert || permissions.is_bailleur)
      ) {
        await userService.updateUser(newUser.id, {
          is_staff: permissions.is_staff,
          is_superuser: permissions.is_superuser,
          is_redacteur: permissions.is_redacteur,
          is_expert: permissions.is_expert,
          expert_pole_ids: permissions.is_expert ? permissions.expert_pole_ids : [],
          is_bailleur: permissions.is_bailleur,
          bailleur_pole_ids: permissions.is_bailleur ? permissions.bailleur_pole_ids : [],
          crasc_id: (permissions.is_staff || permissions.is_redacteur) ? permissions.crasc_id : null,
        });
      }

      toast.success("Utilisateur créé avec succès");
      onSuccess();
    } catch (error) {
      console.error("Error creating user:", error);
      toast.error(error instanceof Error ? error.message : "Erreur lors de la création de l'utilisateur");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">
            Ajouter un utilisateur
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            disabled={loading}
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Basic Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <User className="w-5 h-5 text-[#2a591d]" />
              Informations de base
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Email <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d]"
                    placeholder="admin@pasci.ci"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Username
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    name="username"
                    value={formData.username}
                    onChange={handleChange}
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d]"
                    placeholder="admin"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Prénom
                </label>
                <input
                  type="text"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d]"
                  placeholder="Prénom"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Nom
                </label>
                <input
                  type="text"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d]"
                  placeholder="Nom de famille"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Mot de passe <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={8}
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d]"
                  placeholder="••••••••"
                />
              </div>
              <p className="text-sm text-gray-500 mt-1">Minimum 8 caractères</p>
            </div>
          </div>

          {/* Permissions */}
          {currentUser?.is_staff && (
            <div className="space-y-4 pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#2a591d]" />
                Rôle et permissions
              </h3>

              {/* Admin CRASC : vue simplifiée — rédacteur uniquement, CRASC fixé */}
              {!currentUser.is_superuser ? (
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm text-gray-700">
                    Cet utilisateur sera créé en tant que <strong>Rédacteur CRASC</strong> rattaché à votre CRASC.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Admin CRASC */}
                  <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={permissions.is_staff}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          is_staff: e.target.checked,
                          crasc_id: (!e.target.checked && !prev.is_redacteur) ? null : prev.crasc_id,
                        }))
                      }
                      className="w-5 h-5 text-[#2a591d] rounded focus:ring-[#2a591d]"
                    />
                    <div>
                      <p className="font-semibold text-gray-900">Admin CRASC</p>
                      <p className="text-sm text-gray-600">
                        Accès à l&apos;interface d&apos;administration — limité à son CRASC
                      </p>
                    </div>
                  </label>

                  {/* Rédacteur */}
                  <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={permissions.is_redacteur}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          is_redacteur: e.target.checked,
                          crasc_id: (!e.target.checked && !prev.is_staff) ? null : prev.crasc_id,
                        }))
                      }
                      className="w-5 h-5 text-[#2a591d] rounded focus:ring-[#2a591d]"
                    />
                    <div>
                      <p className="font-semibold text-gray-900">Rédacteur</p>
                      <p className="text-sm text-gray-600">
                        Peut créer du contenu — nécessite validation avant publication
                      </p>
                    </div>
                  </label>

                  {/* Expert des pôles de concertation */}
                  <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={permissions.is_expert}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          is_expert: e.target.checked,
                          expert_pole_ids: e.target.checked ? prev.expert_pole_ids : [],
                        }))
                      }
                      className="w-5 h-5 text-[#2a591d] rounded focus:ring-[#2a591d]"
                    />
                    <div>
                      <p className="font-semibold text-gray-900">Expert des pôles</p>
                      <p className="text-sm text-gray-600">
                        Anime les discussions de ses pôles : lance des sujets, les épingle et les clôt, modère les messages et rédige le récapitulatif
                      </p>
                    </div>
                  </label>

                  {permissions.is_expert && (
                    <div className="ml-2 p-4 bg-green-50 border border-green-200 rounded-lg">
                      <p className="text-sm font-semibold text-gray-700 mb-2">
                        Pôles animés <span className="text-red-500">*</span>
                      </p>
                      {poles.length === 0 ? (
                        <p className="text-sm text-gray-500">Aucun pôle de concertation disponible.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                          {poles.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={permissions.expert_pole_ids.includes(p.id)}
                                onChange={() =>
                                  setPermissions((prev) => ({
                                    ...prev,
                                    expert_pole_ids: prev.expert_pole_ids.includes(p.id)
                                      ? prev.expert_pole_ids.filter((i) => i !== p.id)
                                      : [...prev.expert_pole_ids, p.id],
                                  }))
                                }
                                className="w-4 h-4 text-[#2a591d] rounded focus:ring-[#2a591d]"
                              />
                              {p.name}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bailleur d'un pôle : consultation seule */}
                  <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={permissions.is_bailleur}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          is_bailleur: e.target.checked,
                          bailleur_pole_ids: e.target.checked ? prev.bailleur_pole_ids : [],
                        }))
                      }
                      className="w-5 h-5 text-[#2a591d] rounded focus:ring-[#2a591d]"
                    />
                    <div>
                      <p className="font-semibold text-gray-900">Bailleur d&apos;un pôle</p>
                      <p className="text-sm text-gray-600">
                        Suit les pôles qui lui sont rattachés : consulte les discussions, les membres et les activités, sans droit de modification
                      </p>
                    </div>
                  </label>

                  {permissions.is_bailleur && (
                    <div className="ml-2 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm font-semibold text-gray-700 mb-2">
                        Pôles suivis <span className="text-red-500">*</span>
                      </p>
                      {poles.length === 0 ? (
                        <p className="text-sm text-gray-500">Aucun pôle de concertation disponible.</p>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                          {poles.map((p) => (
                            <label key={p.id} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={permissions.bailleur_pole_ids.includes(p.id)}
                                onChange={() =>
                                  setPermissions((prev) => ({
                                    ...prev,
                                    bailleur_pole_ids: prev.bailleur_pole_ids.includes(p.id)
                                      ? prev.bailleur_pole_ids.filter((i) => i !== p.id)
                                      : [...prev.bailleur_pole_ids, p.id],
                                  }))
                                }
                                className="w-4 h-4 text-[#2a591d] rounded focus:ring-[#2a591d]"
                              />
                              {p.name}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sélecteur CRASC — visible si Admin CRASC ou Rédacteur */}
                  {(permissions.is_staff || permissions.is_redacteur) && (
                    <div className="ml-2 p-4 bg-green-50 border border-green-200 rounded-lg">
                      <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#2a591d]" />
                        CRASC rattaché <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={permissions.crasc_id ?? ""}
                        onChange={(e) =>
                          setPermissions((prev) => ({
                            ...prev,
                            crasc_id: e.target.value ? Number(e.target.value) : null,
                          }))
                        }
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2a591d] focus:border-[#2a591d] bg-white"
                      >
                        <option value="">-- Choisir un CRASC --</option>
                        {crascs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-gray-500 mt-1">
                        {permissions.is_staff
                          ? "Cet admin ne verra que les données de ce CRASC."
                          : "Ce rédacteur ne pourra publier que pour ce CRASC."}
                      </p>
                    </div>
                  )}

                  {/* Superuser */}
                  <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={permissions.is_superuser}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          is_superuser: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 text-[#2a591d] rounded focus:ring-[#2a591d]"
                    />
                    <div>
                      <p className="font-semibold text-gray-900">Superuser</p>
                      <p className="text-sm text-gray-600">
                        Accès complet à toutes les fonctionnalités
                      </p>
                    </div>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-bold disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-[#2a591d] text-white rounded-lg hover:bg-green-700 transition-colors font-bold disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Création...
                </>
              ) : (
                "Créer l'utilisateur"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
