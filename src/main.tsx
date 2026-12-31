import { render } from 'preact'
import './index.css'
import { App } from './v2/App'
import { Catch } from './v2/copiesPage'
import { startDim } from './v2/dim'

startDim()
render(<Catch><App /></Catch>, document.getElementById('app')!)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
}

// Ask the browser to keep this app's data rather than clear it when space runs low or the site goes unvisited.
navigator.storage?.persist?.().catch(() => {})
