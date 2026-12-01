// Onboarding tour. Each step says in which tour version it was added (`since`): someone who finished
// version N only sees steps with since > N, so an update can show just "what's new".
// To add news: add steps with since = TOUR_VERSION + 1 and bump TOUR_VERSION.
export type TourIcon = 'home' | 'sparkles' | 'users' | 'wallet' | 'palette' | 'bell'

export interface TourStep {
  id: string
  since: number
  icon: TourIcon
  title: string
  body: string
  /** Small highlighted line under the body */
  note?: string
  /** Takes the user to a page (and ends the tour) */
  cta?: { label: string; href: string }
}

export const TOUR_VERSION = 1

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome', since: 1, icon: 'home',
    title: '¡Bienvenido a FRIDAY!',
    body: 'Tu app personal en un solo lugar: finanzas, recordatorios, eventos, hábitos, listas y notas. Este recorrido dura un minuto y te muestra lo que conviene saber.',
  },
  {
    id: 'assistant', since: 1, icon: 'sparkles',
    title: 'Tu asistente ✨',
    body: 'El botón de abajo a la derecha entiende lo que le escribas y lo hace por ti.',
    note: '“Gasté 350 en el súper con la BBVA” · “Recuérdame pagar la luz el viernes” · “Ale me pagó el uber”. Cada acción trae un botón para deshacerla.',
  },
  {
    id: 'shared', since: 1, icon: 'users',
    title: 'Gastos compartidos',
    body: 'Si prestas tu tarjeta o divides una cuenta, FRIDAY lleva lo que te deben, lo que toca pagar al banco y el Cierre de cada tarjeta.',
    note: 'Lo encuentras en Finanzas → Cierre.',
  },
  {
    id: 'income', since: 1, icon: 'wallet',
    title: 'Empieza por tu ingreso mensual',
    body: 'Para que tu “disponible” tenga sentido, pon cuánto te cae al mes y qué día inicia tu ciclo. Sin eso, los números de Finanzas no cuadran.',
    note: 'Está en Ajustes → Ciclo e ingreso mensual.',
    cta: { label: 'Ir a Ajustes', href: '/ajustes' },
  },
  {
    id: 'themes', since: 1, icon: 'palette',
    title: 'Elige tu tema',
    body: 'Hay 10 temas, de claros a neón. Lo que elijas se guarda en tu cuenta: lo verás igual en todos tus dispositivos hasta que lo cambies.',
    note: 'Ajustes → Tema.',
  },
  {
    id: 'notifications', since: 1, icon: 'bell',
    title: 'Activa las notificaciones',
    body: 'Para que te avisemos de recordatorios, eventos y hábitos, y recibir tu resumen semanal. Se activan por dispositivo.',
    note: 'Ajustes → Notificaciones. Puedes volver a ver este recorrido cuando quieras desde ahí.',
  },
]
