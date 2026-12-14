import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useLedger } from './store'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)
void useLedger.getState().load()
