import type { LanguageCode } from '../types/rpg';

export interface TranslationBundle {
  appTitle: string;
  startJourney: string;
  continueJourney: string;
  createTrainerTitle: string;
  createTrainerSubtitle: string;
  trainerNameLabel: string;
  starterLabel: string;
  mentorFocusLabel: string;
  beginAdventure: string;
  fight: string;
  bag: string;
  party: string;
  run: string;
  askMentor: string;
  superEffective: string;
  notVeryEffective: string;
  noEffect: string;
  victory: string;
  defeat: string;
  offlineBanner: string;
  voiceOn: string;
  voiceOff: string;
  darkMode: string;
  lightMode: string;
  signInGoogle: string;
  signOut: string;
  pauseMenu: string;
  sprint: string;
  cycle: string;
  aquaCycle: string;
  interact: string;
  weather: string;
  installApp: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: {
    appTitle: 'Grand Master Journey',
    startJourney: 'New Journey',
    continueJourney: 'Continue',
    createTrainerTitle: 'Create Your Aurelia Challenger',
    createTrainerSubtitle: 'Grand Master Kael awaits in Dawnleaf Village to launch your 3D Stadium & Wildlands quest.',
    trainerNameLabel: 'Trainer Name',
    starterLabel: 'Choose Starting Partner',
    mentorFocusLabel: 'Training Philosophy',
    beginAdventure: 'Enter 3D Aurelia',
    fight: 'Fight',
    bag: 'Bag',
    party: 'Switch',
    run: 'Run',
    askMentor: 'Ask Kael',
    superEffective: "It's super effective!",
    notVeryEffective: "It's not very effective...",
    noEffect: 'It had no effect.',
    victory: 'Victory!',
    defeat: 'Party fainted — returning to Sanctuary.',
    offlineBanner: 'Offline Mode — Playing locally; encrypted cloud sync resumes automatically online.',
    voiceOn: 'Voice On',
    voiceOff: 'Muted',
    darkMode: 'Dark Mode',
    lightMode: 'Light Mode',
    signInGoogle: 'Sign In',
    signOut: 'Sign Out',
    pauseMenu: 'Menu',
    sprint: 'Sprint',
    cycle: 'Cycle',
    aquaCycle: 'Aqua-Cycle',
    interact: 'Interact',
    weather: 'Weather',
    installApp: 'Install App',
  },
  ja: {
    appTitle: 'グランドマスター・ジャーニー',
    startJourney: '新しい旅',
    continueJourney: 'つづきから',
    createTrainerTitle: 'アウレリア挑戦者を作成',
    createTrainerSubtitle: '王者カエルがドーンリーフ村であなたの3D冒険の始まりを待っています。',
    trainerNameLabel: 'トレーナー名',
    starterLabel: '最初のパートナー選択',
    mentorFocusLabel: '育成スタイル',
    beginAdventure: '3D世界へ出発',
    fight: 'たたかう',
    bag: 'バッグ',
    party: 'いれかえ',
    run: 'にげる',
    askMentor: 'カエルに相談',
    superEffective: 'こうかは ばつぐんだ！',
    notVeryEffective: 'こうかは いまひとつの ようだ…',
    noEffect: 'こうかが ない ようだ…',
    victory: '勝利！',
    defeat: '全滅した…サンクチュアリへ戻ります。',
    offlineBanner: 'オフラインモード — ローカル保存中。オンライン復帰時に自動暗号化同期します。',
    voiceOn: '音声オン',
    voiceOff: '消音',
    darkMode: 'ダーク',
    lightMode: 'ライト',
    signInGoogle: 'ログイン',
    signOut: 'ログアウト',
    pauseMenu: 'メニュー',
    sprint: 'ダッシュ',
    cycle: 'バイク',
    aquaCycle: '水上バイク',
    interact: '話す/調べる',
    weather: '天候',
    installApp: 'アプリ導入',
  },
  es: {
    appTitle: 'Grand Master Journey',
    startJourney: 'Nueva Aventura',
    continueJourney: 'Continuar',
    createTrainerTitle: 'Crea tu Desafiante de Aurelia',
    createTrainerSubtitle: 'El Gran Maestro Kael te espera en Aldea Hoja Alba para tu viaje 3D.',
    trainerNameLabel: 'Nombre del Entrenador',
    starterLabel: 'Compañero Inicial',
    mentorFocusLabel: 'Filosofía de Entrenamiento',
    beginAdventure: 'Entrar en Aurelia 3D',
    fight: 'Luchar',
    bag: 'Mochila',
    party: 'Cambiar',
    run: 'Huir',
    askMentor: 'Consultar a Kael',
    superEffective: '¡Es súper eficaz!',
    notVeryEffective: 'No es muy eficaz...',
    noEffect: 'No tuvo efecto.',
    victory: '¡Victoria!',
    defeat: 'Equipo debilitado — regresando al Santuario.',
    offlineBanner: 'Modo Sin Conexión — Progreso local en cola para sincronizar.',
    voiceOn: 'Voz Activa',
    voiceOff: 'Silencio',
    darkMode: 'Modo Oscuro',
    lightMode: 'Modo Claro',
    signInGoogle: 'Iniciar Sesión',
    signOut: 'Cerrar Sesión',
    pauseMenu: 'Menú',
    sprint: 'Correr',
    cycle: 'Bici',
    aquaCycle: 'Acua-Bici',
    interact: 'Interactuar',
    weather: 'Clima',
    installApp: 'Instalar App',
  },
  fr: {
    appTitle: 'Grand Master Journey',
    startJourney: 'Nouveau Voyage',
    continueJourney: 'Continuer',
    createTrainerTitle: 'Créez Votre Challenger d’Aurelia',
    createTrainerSubtitle: 'Le Grand Maître Kael vous attend à Aubefeuilles pour votre épopée 3D.',
    trainerNameLabel: 'Nom du Dresseur',
    starterLabel: 'Partenaire de Départ',
    mentorFocusLabel: 'Philosophie',
    beginAdventure: 'Entrer en Aurelia 3D',
    fight: 'Attaquer',
    bag: 'Sac',
    party: 'Échanger',
    run: 'Fuir',
    askMentor: 'Conseil de Kael',
    superEffective: "C'est super efficace !",
    notVeryEffective: "Ce n'est pas très efficace...",
    noEffect: "Ça n'a aucun effet.",
    victory: 'Victoire !',
    defeat: 'Équipe K.O. — retour au Sanctuaire.',
    offlineBanner: 'Mode Hors Ligne — Sauvegarde locale chiffrée en attente.',
    voiceOn: 'Voix Active',
    voiceOff: 'Muet',
    darkMode: 'Mode Sombre',
    lightMode: 'Mode Clair',
    signInGoogle: 'Connexion',
    signOut: 'Déconnexion',
    pauseMenu: 'Menu',
    sprint: 'Sprint',
    cycle: 'Vélo',
    aquaCycle: 'Aqua-Vélo',
    interact: 'Interagir',
    weather: 'Météo',
    installApp: 'Installer',
  },
};
