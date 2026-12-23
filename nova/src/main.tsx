import { LoaderCircle } from 'lucide-react'
import { Component, lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { AssistantProvider } from './assistant/context'
import './index.css'
import { configured } from './lib/supabase'
import AssistantPage from './pages/Assistant'
import Home from './pages/Home'
import { Login, NewPassword, Shell, Welcome } from './pages/Login'
import { AuthProvider, PrefsProvider, StoreProvider, useAuth } from './store'
import { Button, FeedbackProvider } from './ui/kit'
import { Layout } from './ui/Layout'

const Transactions = lazy(() => import('./pages/Transactions')), Goals = lazy(() => import('./pages/Goals')), Planning = lazy(() => import('./pages/Planning')), Reports = lazy(() => import('./pages/Reports')), Settings = lazy(() => import('./pages/Settings'))
const Loading = () => <div role="status" className="grid min-h-[60dvh] place-items-center text-brand"><LoaderCircle size={30} className="animate-spin" /><span className="sr-only">Carregando</span></div>

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Shell title="Algo deu errado" text="Seus dados estão seguros no banco. Recarregue para continuar."><Button className="w-full" onClick={() => location.reload()}>Recarregar</Button></Shell> : this.props.children }
}
function App() {
  const { userId, loading, recovery, signOut } = useAuth()
  if (!configured) return <Shell title="Falta conectar o banco" text="Defina VITE_SUPABASE_URL e VITE_SUPABASE_KEY na hospedagem e publique de novo. O passo a passo está no arquivo LEIA-ME.md."><span /></Shell>
  if (loading) return <Loading />
  if (!userId) return <Login />
  if (recovery) return <NewPassword />
  return <StoreProvider key={userId} userId={userId} fallback={(error, retry) => (error ? <Shell title="Não foi possível carregar" text={error}><div className="space-y-2"><Button className="w-full" onClick={retry}>Tentar de novo</Button><Button className="w-full" variant="ghost" onClick={() => void signOut()}>Sair</Button></div></Shell> : <Loading />)}>
    <BrowserRouter useTransitions={false}><AssistantProvider><Suspense fallback={<Loading />}><Routes><Route element={<Layout />}><Route index element={<Home />} /><Route path="transacoes" element={<Transactions />} /><Route path="metas" element={<Goals />} /><Route path="relatorios" element={<Reports />} /><Route path="planejamento" element={<Planning />} /><Route path="assistente" element={<AssistantPage />} /><Route path="configuracoes" element={<Settings />} /><Route path="*" element={<Navigate to="/" replace />} /></Route></Routes></Suspense><Welcome /></AssistantProvider></BrowserRouter>
  </StoreProvider>
}
function Update() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW()
  return need ? <div role="status" className="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-sage-200 bg-white p-3 pl-4 text-sm shadow-xl lg:bottom-6">Há uma versão nova do NOVA.<Button small onClick={() => void updateServiceWorker(true)}>Atualizar</Button></div> : null
}
createRoot(document.getElementById('root')!).render(<StrictMode><Boundary><PrefsProvider><FeedbackProvider><AuthProvider><App /></AuthProvider><Update /></FeedbackProvider></PrefsProvider></Boundary></StrictMode>)
