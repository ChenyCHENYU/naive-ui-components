import { registerWorkflowDefaultIcons } from './workflow-default-icons'
import { createApp } from 'vue'
import Contracts from './Contracts.vue'

registerWorkflowDefaultIcons()
createApp(Contracts).mount('#app')
