import { createApp } from 'vue';
import '@fontsource-variable/manrope/index.css';
import './styles/theme.css';
import './styles/layout.css';
import App from './App.vue';
import { router } from './router';

createApp(App).use(router).mount('#app');
