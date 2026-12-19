import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './theme.css'
import MatrixPlayground from '../src/main'

createRoot(document.getElementById('root')!).render(
  <MatrixPlayground
    backHref="https://eugenbarbulescu.com/work/"
    credit={{
      name: 'Eugen Bărbulescu',
      home: 'https://eugenbarbulescu.com/',
      links: [
        { platform: 'X', label: 'Project updates on X', href: 'https://x.com/Erupturatis_' },
        {
          platform: 'YouTube',
          label: 'Visualizations on YouTube',
          href: 'https://www.youtube.com/@Essence-d1h',
        },
        {
          platform: 'GitHub',
          label: 'Playground source on GitHub',
          href: 'https://github.com/erupturatis/linear-algebra-playground',
        },
      ],
    }}
  />,
)
