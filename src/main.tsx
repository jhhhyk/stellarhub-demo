import { createRoot } from 'react-dom/client'
import App from './App'
import * as store from './store'
import './styles.css'

// 개발용 window.sh
if (import.meta.env.DEV) Object.assign(window, { sh: store })

createRoot(document.getElementById('root')!).render(<App />)
