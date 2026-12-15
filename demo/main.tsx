import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './theme.css'
import MatrixPlayground from '../src/main'

createRoot(document.getElementById('root')!).render(<MatrixPlayground />)
