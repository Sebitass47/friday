// Copy and palettes of the public landing. Only the landing is bilingual; the app is in Spanish.
export type Lang = 'es' | 'en'
type Text = Record<Lang, string>

export const REPO_URL = 'https://github.com/Sebitass47/friday'
export const LINKEDIN_URL = 'https://www.linkedin.com/in/smdlr/'
export const EMAIL = 'smdlr47@hotmail.com'

export interface Palette {
  name: Text
  bg: string; card: string; ink: string; muted: string; line: string
  accent: string; onAccent: string; glow: string
}

// Fixed on purpose: the landing previews a few themes without touching the visitor's app theme
export const PALETTES: Palette[] = [
  { name: { es: 'Oscuro', en: 'Dark' }, bg: '#0A0A0A', card: '#151517', ink: '#F5F5F6', muted: '#A6A6AD', line: '#2C2C31', accent: '#AF9BFF', onAccent: '#120B2E', glow: 'rgba(107,70,229,.28)' },
  { name: { es: 'Claro', en: 'Light' }, bg: '#F3F3F5', card: '#FFFFFF', ink: '#111113', muted: '#55555E', line: '#DCDCE2', accent: '#5B36D6', onAccent: '#FFFFFF', glow: 'rgba(107,70,229,.18)' },
  { name: { es: 'Cyberpunk', en: 'Cyberpunk' }, bg: '#0B0720', card: '#170E3D', ink: '#F1EEFF', muted: '#B3AAD6', line: '#35287A', accent: '#00F0FF', onAccent: '#06041A', glow: 'rgba(255,43,214,.28)' },
  { name: { es: 'Terminal', en: 'Terminal' }, bg: '#000000', card: '#07130A', ink: '#C8FFD9', muted: '#6FBF8A', line: '#175028', accent: '#00FF66', onAccent: '#000000', glow: 'rgba(0,255,102,.14)' },
  { name: { es: 'Sakura', en: 'Sakura' }, bg: '#FFF4F7', card: '#FFFFFF', ink: '#3A1424', muted: '#7A4A5E', line: '#F2CFDC', accent: '#B02A5E', onAccent: '#FFFFFF', glow: 'rgba(244,114,182,.25)' },
]

export const COPY = {
  es: {
    langLabel: 'Idioma', navShots: 'Capturas', navModules: 'Módulos', navTech: 'Cómo está hecho', navCode: 'Código', login: 'Iniciar sesión',
    tagline: 'Proyecto personal de Sebastián Martínez de la Rosa · en producción y en uso diario',
    h1a: 'Mi dinero, mis pendientes y mi día, en', h1b: 'una sola app',
    intro: 'FRIDAY es una PWA que diseñé, construí y opero de principio a fin: frontend, API, tareas programadas, notificaciones, un asistente con IA y el servidor donde corre.',
    ctaCode: 'Ver el código', themesHint: 'La app tiene 10 temas. Prueba algunos aquí:',
    assistant: 'Asistente', fake: 'Demo con datos ficticios', available: 'Disponible este ciclo', income: 'Ingreso $20,000 · Compromisos $8,500',
    hint: 'Envía una de las frases de abajo. En la app real se escribe o se dicta, y queda guardado.', suggest: 'Toca para enviar', reset: 'Reiniciar demo',
    looks: 'Así se ve', looksNote: 'Capturas reales de la app con una cuenta de demostración y datos inventados.', phone: 'En el celular',
    altHome: 'Inicio en el celular, tema claro', altCal: 'Calendario en el celular, tema oscuro', altLists: 'Listas en el celular, tema Sakura',
    what: 'Qué hace', how: 'Cómo está hecho', decTitle: 'Decisiones que me gusta explicar',
    haveAccount: '¿Ya tienes cuenta?', invite: 'El registro es solo por invitación.', footer: 'FRIDAY · hecho por Sebastián Martínez de la Rosa',
  },
  en: {
    langLabel: 'Language', navShots: 'Screenshots', navModules: 'Modules', navTech: 'How it’s built', navCode: 'Code', login: 'Sign in',
    tagline: 'A personal project by Sebastián Martínez de la Rosa · in production and used daily',
    h1a: 'My money, my to-dos and my day, in', h1b: 'one app',
    intro: 'FRIDAY is a PWA I designed, built and run end to end: frontend, API, scheduled jobs, notifications, an AI assistant and the server it lives on.',
    ctaCode: 'View the code', themesHint: 'The app has 10 themes. Try a few here:',
    assistant: 'Assistant', fake: 'Demo with made-up data', available: 'Available this cycle', income: 'Income $20,000 · Commitments $8,500',
    hint: 'Send one of the sentences below. In the real app you type or dictate it, and it gets saved.', suggest: 'Tap to send', reset: 'Reset demo',
    looks: 'What it looks like', looksNote: 'Real screenshots from a demo account with made-up data. The app itself is in Spanish.', phone: 'On the phone',
    altHome: 'Home on a phone, light theme', altCal: 'Calendar on a phone, dark theme', altLists: 'Lists on a phone, Sakura theme',
    what: 'What it does', how: 'How it’s built', decTitle: 'Decisions I like to talk about',
    haveAccount: 'Already have an account?', invite: 'Sign-up is invite only.', footer: 'FRIDAY · built by Sebastián Martínez de la Rosa',
  },
} satisfies Record<Lang, Record<string, string>>

// Scripted assistant demo: nothing is sent anywhere
export const PROMPTS: { q: Text; a: Text; cost: number }[] = [
  { q: { es: 'Gasté 450 en el súper con débito', en: 'I spent 450 on groceries with debit' }, a: { es: 'Listo: gasto de $450 en Súper, débito.', en: 'Done: $450 expense in Groceries, debit.' }, cost: 450 },
  { q: { es: 'Cena de 900 con la tarjeta, a medias con Alex', en: '900 dinner on the card, split with Alex' }, a: { es: 'Registré $450 como tuyos. Alex te debe $450.', en: 'Logged $450 as yours. Alex owes you $450.' }, cost: 450 },
  { q: { es: 'Recuérdame pagar el internet el viernes', en: 'Remind me to pay the internet bill on Friday' }, a: { es: 'Recordatorio creado para el viernes: Pagar el internet.', en: 'Reminder set for Friday: Pay the internet bill.' }, cost: 0 },
]

export const SHOTS: { file: string; name: Text; caption: Text }[] = [
  { file: 'home', name: { es: 'Inicio', en: 'Home' }, caption: { es: 'El día de un vistazo: dinero del ciclo, pendientes, eventos, listas y hábitos. Tema Oscuro.', en: 'The day at a glance: money this cycle, to-dos, events, lists and habits. Dark theme.' } },
  { file: 'finanzas', name: { es: 'Finanzas', en: 'Finances' }, caption: { es: 'Saldo disponible día a día y gasto por categoría. Tema Claro.', en: 'Available balance day by day and spending by category. Light theme.' } },
  { file: 'cierre', name: { es: 'Cierre de tarjetas', en: 'Card statements' }, caption: { es: 'Cuánto pagar al banco, cuánto es tuyo y cuánto te deben. Tema Magnate.', en: 'What to pay the bank, what is yours and what others owe you. Magnate theme.' } },
  { file: 'recordatorios', name: { es: 'Recordatorios', en: 'Reminders' }, caption: { es: 'Pendientes por fecha, con etiquetas, subtareas y avisos. Tema Atardecer.', en: 'To-dos by date, with labels, subtasks and alerts. Sunset theme.' } },
  { file: 'listas', name: { es: 'Listas', en: 'Lists' }, caption: { es: 'Listas con progreso que se pueden compartir. Tema Sakura.', en: 'Shareable lists with progress. Sakura theme.' } },
  { file: 'estadisticas', name: { es: 'Estadísticas', en: 'Statistics' }, caption: { es: 'Rachas y cumplimiento de hábitos. Tema Bosque.', en: 'Habit streaks and completion rates. Forest theme.' } },
  { file: 'focus', name: { es: 'Focus', en: 'Focus' }, caption: { es: 'Pomodoro con fondos animados y sonidos ambientales.', en: 'Pomodoro with animated backgrounds and ambient sounds.' } },
]

export const MODULES: { name: Text; text: Text }[] = [
  { name: { es: 'Finanzas por ciclo', en: 'Pay-cycle finances' }, text: { es: 'Disponible real, meses sin intereses, metas, recurrentes y proyección a 12 meses.', en: 'Real available balance, interest-free installments, goals, recurring bills and a 12-month projection.' } },
  { name: { es: 'Gastos compartidos', en: 'Shared expenses' }, text: { es: 'Divide cargos, registra cobros y cuadra cada estado de cuenta contra el banco.', en: 'Split charges, log repayments and reconcile each card statement with the bank.' } },
  { name: { es: 'Asistente con IA', en: 'AI assistant' }, text: { es: 'Lenguaje natural a acciones: gastos, cobros, recordatorios y listas, con deshacer.', en: 'Natural language into actions: expenses, repayments, reminders and lists, with undo.' } },
  { name: { es: 'Recordatorios y eventos', en: 'Reminders and events' }, text: { es: 'Calendario mensual, eventos de varios días, subtareas y avisos push.', en: 'Monthly calendar, multi-day events, subtasks and push alerts.' } },
  { name: { es: 'Notas y listas', en: 'Notes and lists' }, text: { es: 'Notas con color y etiquetas, listas con progreso.', en: 'Colored, tagged notes and lists with progress.' } },
  { name: { es: 'Compartir', en: 'Sharing' }, text: { es: 'Recordatorios, eventos, listas y notas entre usuarios, con notificaciones de cambios.', en: 'Reminders, events, lists and notes between users, with change notifications.' } },
  { name: { es: 'Hábitos', en: 'Habits' }, text: { es: 'Tracker semanal con días programados y rachas.', en: 'Weekly tracker with scheduled days and streaks.' } },
  { name: { es: 'Estadísticas', en: 'Statistics' }, text: { es: 'Historial de hábitos, cumplimiento y gasto contra ciclos anteriores.', en: 'Habit history, completion rates and spending against past cycles.' } },
  { name: { es: 'Espacio Focus', en: 'Focus space' }, text: { es: 'Pomodoro, fondos 3D animados y mezclador de sonidos ambientales.', en: 'Pomodoro, animated 3D backgrounds and an ambient sound mixer.' } },
]

export const LAYERS: { name: Text; tech: Text }[] = [
  { name: { es: 'Frontend', en: 'Frontend' }, tech: { es: 'Next.js App Router, TypeScript estricto, Tailwind, PWA con Service Worker', en: 'Next.js App Router, strict TypeScript, Tailwind, PWA with Service Worker' } },
  { name: { es: 'API', en: 'API' }, tech: { es: 'FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, autenticación JWT', en: 'FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, JWT auth' } },
  { name: { es: 'Trabajo en segundo plano', en: 'Background jobs' }, tech: { es: 'Celery, Celery Beat, Redis y Web Push con VAPID', en: 'Celery, Celery Beat, Redis and Web Push with VAPID' } },
  { name: { es: 'Infraestructura', en: 'Infrastructure' }, tech: { es: 'Docker Compose, nginx, Let’s Encrypt, VPS propio y CI/CD con GitHub Actions', en: 'Docker Compose, nginx, Let’s Encrypt, own VPS and CI/CD with GitHub Actions' } },
]

export const DECISIONS: { name: Text; text: Text }[] = [
  { name: { es: 'La IA propone, el backend decide', en: 'The AI proposes, the backend decides' }, text: { es: 'Cada acción se vuelve a validar en el servidor antes de guardarse, y las cuentas del reparto las hace el código, no el modelo. Hay límite por minuto y tope de gasto mensual.', en: 'Every action is validated again on the server before it is saved, and split math is done by code, not the model. There is a per-minute limit and a monthly spend cap.' } },
  { name: { es: 'Ciclos, no meses', en: 'Pay cycles, not months' }, text: { es: 'Toda la proyección sigue el día en que cae el ingreso y el día de corte de cada tarjeta.', en: 'The whole projection follows payday and each card’s closing date.' } },
  { name: { es: 'Notificaciones sin ruido', en: 'Notifications without noise' }, text: { es: 'Los cambios en algo compartido se agrupan 60 segundos y se envían desde una cola, sin bloquear la petición.', en: 'Changes to shared items are batched for 60 seconds and sent from a queue, never blocking the request.' } },
  { name: { es: 'Del push a producción', en: 'From push to production' }, text: { es: 'Un push a main reconstruye los contenedores y aplica migraciones, sin pasos manuales.', en: 'A push to main rebuilds the containers and runs migrations, with no manual steps.' } },
]
