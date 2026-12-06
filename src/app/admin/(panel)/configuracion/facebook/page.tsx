import { notFound, redirect } from 'next/navigation'
import { isPanelFeatureOn } from '@/config/panel'

/** Facebook tiene su propia sección: la dirección de antes lleva a sus ajustes (si está encendida). */
export default function OldFacebookSettingsPage() {
  if (!isPanelFeatureOn('facebook')) notFound()
  redirect('/admin/facebook/ajustes')
}
