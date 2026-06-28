// Background task definitions MUST be imported before registerRootComponent.
// When Android/iOS wakes the app headlessly (e.g. to process a GPS update),
// the React tree never renders — so any defineTask call that lives behind a
// component import would never run. Importing here guarantees the task is
// always registered, regardless of how the OS launched the process.
import './src/services/backgroundTasks';   // registers TASK_BG_LOCATION, TASK_BG_FETCH
import './src/services/BackgroundService'; // registers TASK_VOICE_SUBMISSION

import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
