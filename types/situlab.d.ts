// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

export type Contenu = 'vue' | 'diagnostic';
export type Portee = 'page' | 'domaine';
export type Effet = 'autoriser' | 'refuser';
export type CodeLiaison =
  | 'recherche' | 'introuvable' | 'fermee' | 'a-appairer'
  | 'appairage' | 'verrouillee' | 'interdite' | 'prete';

export interface Adresse { origine: string; hote: string; chemin: string; adresse: string }

export interface Regle {
  id: string; origine: string; hote: string; chemin: string; adresse: string;
  portee: Portee; effet: Effet; contenu: Contenu; cree: number; expire: number | null;
}

export interface Decision { etat: 'aucune' | 'vue' | 'diagnostic' | 'refuse'; regle: Regle | null }

export interface Agent { nom: string; projet: string }

export interface DemandePage {
  id: string; adresse: string | null; onglet: number | null; agent: Agent; raison: string;
  contenu: Contenu; image: 'auto' | 'oui' | 'non'; complet: boolean;
}

export interface DemandeEnAttente {
  id: string; adresse: string; agent: Agent; raison: string; contenu: Contenu;
  image: boolean; complet: boolean; redirigee: boolean; ouverte: boolean; echeance: number;
}

export interface Choix {
  effet: Effet; portee: Portee; contenu: Contenu; duree: number | null; uneFois: boolean;
}

export interface Projet { depot: string; spoke: string }

export interface Liaison {
  code: CodeLiaison; version: string; codeAppairage: string; alerte: string; depuis: number;
}

export interface Etape { nom: string; etat: 'attente' | 'encours' | 'faite' | 'passee' | 'echec'; detail: string }

export interface Activite {
  id: string; genre: 'partage' | 'lecture'; titre: string; agent: string; adresse: string;
  etat: 'encours' | 'reussie' | 'echec'; etapes: Etape[]; debut: number; fin: number | null;
  bilan: string; partiel: boolean; tabId: number | null;
}

export interface EntreeJournal {
  id: string; date: number; genre: 'partage' | 'lecture' | 'refus' | 'regle' | 'liaison';
  hote: string; adresse: string; agent: string; texte: string;
}

export interface MessageConsole {
  niveau: string; texte: string; source: string; ligne: number; colonne: number;
  pile: string; date: number; nombre: number;
}

export interface Echange { entetes: Record<string, string>; corps: string }

export interface RequeteReseau {
  methode: string; adresse: string; genre: string; statut: number; duree: number;
  taille: number; erreur: string; cache: boolean; date: number; requete?: Echange; reponse?: Echange;
}

export interface Contexte {
  langue: string; navigateur: string; fenetre: { largeur: number; hauteur: number; ratio: number };
  defilement: { position: number; hauteur: number };
  chargement: { reponse: number; document: number; complet: number };
}

export interface Paquet {
  version: 1; id: string; date: string; origine: 'partage' | 'agent'; agent: Agent | null;
  adresse: string; titre: string; contenu: Contenu; profondeur: 'simple' | 'complet';
  partiel: string;
  vue: { texte: string; tronque: boolean; image: string | null; imageAbsente: string };
  console: MessageConsole[]; reseau: RequeteReseau[]; contexte: Contexte;
  masquage: { total: number; types: Record<string, number>; zones: number };
  avertissement: string;
}

export interface Extraction {
  adresse: string; titre: string; texte: string; tronque: boolean; formulaireEnCours: boolean;
  contexte: Contexte; ressources: RequeteReseau[]; console: MessageConsole[] | null;
}
