import { registerWorkflowDefaultIcons } from './workflow-default-icons'
import { createApp } from 'vue'
import SceneContracts from './SceneContracts.vue'

registerWorkflowDefaultIcons()
createApp(SceneContracts).mount('#app')
