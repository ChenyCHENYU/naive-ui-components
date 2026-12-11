<!--
 * @Description: C_Login - 通用插拔式登录组件
 * 通过 features prop 控制功能模块的显隐，样式通过 CSS 变量覆盖
-->
<template>
  <div
    class="c-login-panel"
    :style="themeStyle"
  >
    <!-- ===== Logo / 标题区 ===== -->
    <div class="c-login__header">
      <slot name="logo">
        <div
          v-if="mergedProps.logoIcon"
          class="c-login__logo"
        >
          <C_Icon
            :name="mergedProps.logoIcon"
            :size="36"
            class="c-login__logo-icon"
          />
        </div>
      </slot>
      <h2 class="c-login__title">{{ mergedProps.title }}</h2>
      <p
        v-if="mergedProps.subtitle && activeTab !== 'register'"
        class="c-login__subtitle"
      >
        {{ mergedProps.subtitle }}
      </p>
      <!-- 注册视图的副标题 -->
      <p
        v-if="activeTab === 'register'"
        class="c-login__subtitle c-login__subtitle--register"
      >
        {{ t('cl_register', '注册账号') }}
      </p>
    </div>

    <!-- ===== 密码登录表单（默认视图） ===== -->
    <ElForm
      v-show="activeTab === 'password' && feat.passwordLogin"
      ref="passwordFormRef"
      :model="passwordForm"
      :rules="passwordRules"
      class="c-login__form"
    >
      <ElFormItem
        prop="username"
        class="c-login__form-item"
      >
        <ElInput
          v-model="passwordForm.username"
          :disabled="props.loading"
          :placeholder="t('cl_username_ph', '请输入用户名')"
          clearable
        >
          <template #prefix>
            <C_Icon
              name="mdi:account-outline"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>

      <ElFormItem
        prop="password"
        class="c-login__form-item"
      >
        <ElInput
          v-model="passwordForm.password"
          :disabled="props.loading"
          type="password"
          show-password
          :placeholder="t('cl_password_ph', '请输入密码')"
          clearable
          @keyup.enter="handlePasswordSubmit"
        >
          <template #prefix>
            <C_Icon
              name="mdi:lock-outline"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>

      <!-- 宿主扩展字段只获得账号与忙碌状态，不暴露密码。 -->
      <slot
        name="password-fields"
        :username="passwordForm.username"
        :loading="props.loading || submitting"
      />

      <!-- 记住我 + 忘记密码 -->
      <div
        v-if="feat.rememberMe || feat.forgotPassword"
        class="c-login__aux-row"
      >
        <ElCheckbox
          v-if="feat.rememberMe"
          v-model="rememberMe"
          class="c-login__remember"
        >
          {{ t('cl_remember', '记住我') }}
        </ElCheckbox>
        <button
          type="button"
          v-if="feat.forgotPassword"
          class="c-login__forgot"
          @click="emit('forgot-password')"
        >
          {{ t('cl_forgot', '忘记密码？') }}
        </button>
      </div>
    </ElForm>

    <!-- ===== 验证码登录表单 ===== -->
    <ElForm
      v-show="activeTab === 'captcha'"
      ref="captchaFormRef"
      :model="captchaForm"
      :rules="captchaRules"
      class="c-login__form"
    >
      <ElFormItem
        prop="account"
        class="c-login__form-item"
      >
        <ElInput
          v-model="captchaForm.account"
          :placeholder="t('cl_phone_ph', '请输入手机号')"
          clearable
          maxlength="11"
        >
          <template #prefix>
            <C_Icon
              name="mdi:cellphone"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>

      <ElFormItem
        prop="code"
        class="c-login__form-item"
      >
        <div class="c-login__code-row">
          <ElInput
            v-model="captchaForm.code"
            :placeholder="t('cl_code_ph', '请输入验证码')"
            clearable
            class="c-login__code-input"
            @keyup.enter="handleCaptchaSubmit"
          >
            <template #prefix>
              <C_Icon
                name="mdi:shield-key-outline"
                :size="16"
                class="c-login__input-icon"
              />
            </template>
          </ElInput>
          <ElButton
            :disabled="countdown > 0 || !captchaForm.account"
            class="c-login__send-code-btn"
            @click="handleSendCode"
          >
            {{
              countdown > 0
                ? `${countdown}s ${t('cl_resend', '后重发')}`
                : t('cl_get_code', '获取验证码')
            }}
          </ElButton>
        </div>
      </ElFormItem>
    </ElForm>

    <!-- ===== 人机验证拼图（仅密码登录模式） ===== -->
    <div
      v-if="feat.captchaVerify && activeTab === 'password'"
      class="c-login__captcha-wrap"
    >
      <C_Captcha
        ref="captchaRef"
        theme="dark"
        :provider="props.captchaProvider"
        :challenge-url="props.captchaChallengeUrl"
        :verifier="props.captchaVerifier"
        :require-server-verification="props.requireCaptchaServerVerification"
        :verification-timeout="props.captchaVerificationTimeout"
        @success="handleCaptchaSuccess"
        @fail="clearCaptchaProof"
        @change="handleCaptchaChange"
        @visible-change="emit('captcha-visible-change', $event)"
      />
    </div>

    <!-- ===== 登录按钮（密码和验证码模式） ===== -->
    <ElButton
      class="w-full c-login__submit-btn"
      v-if="activeTab === 'password' || activeTab === 'captcha'"
      type="primary"
      data-ui-block
      :loading="props.loading || submitting"
      :disabled="
        props.loading ||
        submitting ||
        props.submitDisabled ||
        (activeTab === 'password' && feat.captchaVerify && !captchaValid)
      "
      @click="
        activeTab === 'password'
          ? handlePasswordSubmit()
          : handleCaptchaSubmit()
      "
    >
      {{
        activeTab === 'password' && feat.captchaVerify && !captchaValid
          ? t('cl_verify_first', '请先完成人机验证')
          : t('cl_login_btn', '登 录')
      }}
    </ElButton>

    <!-- ===== 返回按钮（验证码子视图） ===== -->
    <ElButton
      class="w-full c-login__back-btn"
      v-if="activeTab === 'captcha'"
      data-ui-block
      @click="activeTab = defaultMode"
    >
      {{ t('cl_back', '返回') }}
    </ElButton>

    <!-- ===== 扫码登录面板 ===== -->
    <div
      v-if="activeTab === 'qrcode'"
      class="c-login__qr-panel"
    >
      <div class="c-login__qr-frame">
        <C_QRCode
          v-if="qrcodeValue"
          :value="qrcodeValue"
          :size="148"
          :margin="1"
          :show-border="false"
          color="#ffffff"
          bg-color="#000000"
          error-correction-level="M"
        />
        <div
          v-else
          class="c-login__qr-placeholder"
        >
          {{ t('cl_qr_missing', '请配置二维码地址') }}
        </div>
        <div
          v-if="qrcodeValue"
          class="c-login__qr-scan-line"
        />
        <div class="c-login__qr-corner c-login__qr-corner--tl" />
        <div class="c-login__qr-corner c-login__qr-corner--tr" />
        <div class="c-login__qr-corner c-login__qr-corner--bl" />
        <div class="c-login__qr-corner c-login__qr-corner--br" />
      </div>
      <p class="c-login__qr-hint">
        <C_Icon
          name="mdi:cellphone-check"
          :size="13"
        />
        {{ t('cl_qr_hint', '打开手机扫码后点击「确认」即可登录') }}
      </p>
      <ElButton
        text
        size="small"
        class="c-login__qr-refresh"
        @click="handleQrcodeRefresh"
      >
        <template #icon>
          <C_Icon
            name="mdi:refresh"
            :size="12"
          />
        </template>
        {{ t('cl_qr_refresh', '二维码已失效？点击刷新') }}
      </ElButton>
    </div>

    <!-- ===== 返回按钮（扫码子视图，在二维码下方） ===== -->
    <ElButton
      class="w-full c-login__back-btn"
      v-if="activeTab === 'qrcode'"
      data-ui-block
      @click="activeTab = defaultMode"
    >
      {{ t('cl_back', '返回') }}
    </ElButton>

    <!-- ===== 注册表单 ===== -->
    <ElForm
      v-show="activeTab === 'register'"
      ref="registerFormRef"
      :model="registerForm"
      :rules="registerRules"
      class="c-login__form"
    >
      <ElFormItem
        prop="phone"
        class="c-login__form-item"
      >
        <ElInput
          v-model="registerForm.phone"
          :placeholder="t('cl_phone_ph', '请输入手机号')"
          clearable
          maxlength="11"
        >
          <template #prefix>
            <C_Icon
              name="mdi:cellphone"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>

      <ElFormItem
        prop="code"
        class="c-login__form-item"
      >
        <div class="c-login__code-row">
          <ElInput
            v-model="registerForm.code"
            :placeholder="t('cl_code_ph', '请输入验证码')"
            clearable
            class="c-login__code-input"
          >
            <template #prefix>
              <C_Icon
                name="mdi:shield-key-outline"
                :size="16"
                class="c-login__input-icon"
              />
            </template>
          </ElInput>
          <ElButton
            :disabled="regCountdown > 0 || !registerForm.phone"
            class="c-login__send-code-btn"
            @click="handleRegSendCode"
          >
            {{
              regCountdown > 0
                ? `${regCountdown}s ${t('cl_resend', '后重发')}`
                : t('cl_get_code', '获取验证码')
            }}
          </ElButton>
        </div>
      </ElFormItem>

      <ElFormItem
        prop="password"
        class="c-login__form-item"
      >
        <ElInput
          v-model="registerForm.password"
          type="password"
          show-password
          :placeholder="t('cl_password_ph', '请输入密码')"
        >
          <template #prefix>
            <C_Icon
              name="mdi:lock-outline"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>

      <ElFormItem
        prop="confirmPassword"
        class="c-login__form-item"
      >
        <ElInput
          v-model="registerForm.confirmPassword"
          type="password"
          show-password
          :placeholder="t('cl_confirm_pw_ph', '请再次输入密码')"
          @keyup.enter="handleRegisterSubmit"
        >
          <template #prefix>
            <C_Icon
              name="mdi:lock-check-outline"
              :size="16"
              class="c-login__input-icon"
            />
          </template>
        </ElInput>
      </ElFormItem>
    </ElForm>

    <!-- ===== 注册确认按钮 ===== -->
    <ElButton
      class="w-full c-login__submit-btn"
      v-if="activeTab === 'register'"
      type="primary"
      data-ui-block
      :loading="props.loading || submitting"
      :disabled="props.loading || props.submitDisabled || submitting"
      @click="handleRegisterSubmit"
    >
      {{ t('cl_confirm', '确认') }}
    </ElButton>

    <!-- ===== 注册视图返回按钮 ===== -->
    <ElButton
      class="w-full c-login__back-btn"
      v-if="activeTab === 'register'"
      data-ui-block
      @click="activeTab = defaultMode"
    >
      {{ t('cl_back', '返回') }}
    </ElButton>

    <!-- ===== 登录方式切换（仅密码登录默认视图显示） ===== -->
    <div
      v-if="activeTab !== 'register' && switchModes.length > 0"
      class="c-login__mode-switch"
    >
      <ElButton
        v-if="feat.passwordLogin && activeTab !== 'password'"
        class="c-login__mode-btn"
        size="small"
        @click="activeTab = 'password'"
        >{{ t('cl_password_login', '密码登录') }}</ElButton
      >
      <ElButton
        v-if="feat.captchaLogin && activeTab !== 'captcha'"
        class="c-login__mode-btn"
        size="small"
        @click="activeTab = 'captcha'"
      >
        {{ t('cl_captcha_login', '验证码登录') }}
      </ElButton>
      <ElButton
        v-if="feat.qrcodeLogin && activeTab !== 'qrcode'"
        class="c-login__mode-btn"
        size="small"
        @click="activeTab = 'qrcode'"
      >
        {{ t('cl_qr_login', '扫码登录') }}
      </ElButton>
    </div>

    <!-- ===== 其他登录方式（仅密码登录默认视图显示） ===== -->
    <template
      v-if="activeTab === 'password' && feat.socialLogin && socialList.length"
    >
      <ElDivider class="c-login__divider">{{
        t('cl_social_login', '其他账号登录')
      }}</ElDivider>
      <div class="c-login__social-row">
        <ElTooltip
          v-for="provider in socialList"
          :key="provider.key"
          trigger="hover"
          placement="top"
        >
          <template #default>
            <ElButton
              circle
              :aria-label="provider.label"
              class="c-login__social-btn"
              @click="emit('social-login', provider.key)"
            >
              <template #icon>
                <C_Icon
                  :name="provider.icon"
                  :size="16"
                />
              </template>
            </ElButton> </template
          ><template #content> {{ provider.label }}</template>
        </ElTooltip>
      </div>
    </template>

    <!-- ===== 注册入口（仅密码登录默认视图显示） ===== -->
    <div
      v-if="activeTab !== 'register' && feat.register"
      class="c-login__register-row"
    >
      <ElText class="c-login__register-hint">{{
        t('cl_no_account', '还没有账号？')
      }}</ElText>
      <button
        type="button"
        class="c-login__register-link"
        @click="activeTab = 'register'"
      >
        {{ t('cl_register', '注册账号') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import {
    ElButton,
    ElCheckbox,
    ElDivider,
    ElForm,
    ElFormItem,
    ElInput,
    ElText,
    ElTooltip,
    type FormInstance as FormInst,
    type FormItemRule,
    type FormRules,
  } from 'element-plus'

  import {
    computed,
    onMounted,
    onUnmounted,
    reactive,
    ref,
    shallowRef,
    watch,
    type Ref,
  } from 'vue'
  import C_Icon from '../C_Icon/index.vue'
  import { useLoginLocale } from './locale'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import C_Captcha from '../C_Captcha/index.vue'
  import type { CaptchaSuccessPayload } from '../C_Captcha/types'
  import C_QRCode from '../C_QRCode/index.vue'
  import { getItem, removeItem, setItem } from '../../utils/storage'
  import { useActionTask } from '../../composables/useActionTask'
  import {
    DEFAULT_FEATURES,
    DEFAULT_SOCIAL_PROVIDERS,
    type LoginProps,
    type PasswordFormData,
    type CaptchaFormData,
    type RegisterFormData,
  } from './types'

  // 玻璃中性色保留领域外观，品牌强调来自当前 Provider。
  const themeStyle = useComponentTheme()

  const { t } = useLoginLocale()

  const createLoginRules = (
    field: string,
    pattern: RegExp,
    patternMessage: string
  ): FormItemRule[] => [
    {
      required: true,
      message: t('cl_required', `${field}不能为空`, { field }),
      trigger: 'blur',
    },
    {
      validator: (_rule, value: unknown) =>
        !value || (typeof value === 'string' && pattern.test(value)),
      message: patternMessage,
      trigger: 'blur',
    },
  ]

  const MOBILE_PATTERN = /^(?:(?:\+|00)86)?1[3-9]\d{9}$/
  const PASSWORD_PATTERN =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{6,20}$/

  // ===== Props & Emits =====
  const props = withDefaults(defineProps<LoginProps>(), {
    loading: false,
    storageKey: 'c_login_remember',
    defaultUsername: '',
    defaultPassword: '',
    captchaProvider: 'puzzle-captcha',
    requireCaptchaServerVerification: false,
    captchaVerificationTimeout: 10_000,
  })

  const emit = defineEmits<{
    (e: 'submit', data: PasswordFormData): void
    (e: 'captcha-submit', data: CaptchaFormData): void
    (e: 'send-code', account: string): void
    (e: 'social-login', provider: string): void
    (e: 'forgot-password'): void
    (e: 'qrcode-refresh'): void
    (e: 'register-submit', data: RegisterFormData): void
    (e: 'register-send-code', phone: string): void
    (e: 'captcha-visible-change', visible: boolean): void
    (e: 'username-change', username: string): void
  }>()

  // ===== 合并 Props（填充默认值） =====
  const mergedProps = computed(() => ({
    ...props,
    title: props.title ?? t('cl_welcome', '欢迎回来'),
    features: { ...DEFAULT_FEATURES, ...props.features },
    socialProviders: props.socialProviders ?? DEFAULT_SOCIAL_PROVIDERS,
  }))

  const feat = computed(
    () => mergedProps.value.features as Required<typeof DEFAULT_FEATURES>
  )
  const socialList = computed(() => mergedProps.value.socialProviders!)

  type LoginMode = 'password' | 'captcha' | 'qrcode' | 'register'
  type SubmissionMode = Exclude<LoginMode, 'qrcode'>
  const activeTab = ref<LoginMode | null>('password')
  const modeEnabled = (mode: LoginMode) => {
    if (mode === 'register') return feat.value.register
    return mode === 'password'
      ? feat.value.passwordLogin
      : mode === 'captcha'
        ? feat.value.captchaLogin
        : feat.value.qrcodeLogin
  }
  const primaryModes: readonly LoginMode[] = ['password', 'captcha', 'qrcode']
  const defaultMode = computed(
    () =>
      primaryModes.find(modeEnabled) ??
      (feat.value.register ? 'register' : null)
  )
  const switchModes = computed(() =>
    primaryModes.filter(mode => mode !== activeTab.value && modeEnabled(mode))
  )
  const submitTasks = useActionTask<string>()
  const submitting = computed(
    () => activeTab.value !== null && submitTasks.isRunning(activeTab.value)
  )
  let disposed = false
  let formVersion = 0
  watch(activeTab, () => formVersion++, { flush: 'sync' })
  // 同步确认功能开关，旧表单在本轮渲染前也不能通过回车继续提交。
  watch(
    () => [
      feat.value.passwordLogin,
      feat.value.captchaLogin,
      feat.value.qrcodeLogin,
      feat.value.register,
    ],
    () => {
      if (!activeTab.value || !modeEnabled(activeTab.value))
        activeTab.value = defaultMode.value
    },
    { immediate: true, flush: 'sync' }
  )

  const canSubmit = (mode: SubmissionMode) =>
    !disposed &&
    activeTab.value === mode &&
    modeEnabled(mode) &&
    !props.loading &&
    !props.submitDisabled &&
    (mode !== 'password' || !feat.value.captchaVerify || captchaValid.value)

  async function submitValidated<T extends object>(
    mode: SubmissionMode,
    formRef: Ref<FormInst | null>,
    model: T,
    publish: (snapshot: T) => void
  ) {
    await submitTasks.run(
      mode,
      async () => {
        const form = formRef.value
        if (!form) return
        const version = formVersion
        const snapshot = { ...model }
        try {
          await form.validate()
        } catch {
          return // 原生表单显示行内错误，任务锁在 finally 中释放。
        }
        if (
          !canSubmit(mode) ||
          version !== formVersion ||
          form !== formRef.value ||
          !Object.keys(snapshot).every(
            key => snapshot[key as keyof T] === model[key as keyof T]
          )
        )
          return
        publish(snapshot)
      },
      () => canSubmit(mode)
    )
  }

  // ===== 密码表单 =====
  const passwordFormRef = ref<FormInst | null>(null)
  const passwordForm = reactive<PasswordFormData>({
    username: props.defaultUsername ?? '',
    password: props.defaultPassword ?? '',
  })

  const passwordRules = computed<FormRules>(() => ({
    username: [
      {
        required: true,
        message: t('cl_username_rule', '请输入用户名'),
        trigger: 'blur',
      },
    ],
    password: [
      {
        required: true,
        message: t('cl_password_rule', '请输入密码'),
        trigger: 'blur',
      },
    ],
  }))

  // 初始预填、记住的账号和每次输入使用同一事件，宿主可同步扩展字段。
  watch(
    () => passwordForm.username,
    username => emit('username-change', username),
    { immediate: true, flush: 'sync' }
  )

  // ===== 记住我 =====
  const rememberMe = ref(false)
  let restoringRememberedAccount = false

  watch(
    [rememberMe, () => passwordForm.username],
    ([remember, username]) => {
      if (restoringRememberedAccount) return
      if (remember) setItem(props.storageKey, { username })
      else removeItem(props.storageKey)
    },
    { flush: 'sync' }
  )

  onMounted(() => {
    watch(
      () => props.storageKey,
      (key, previousKey) => {
        if (previousKey !== undefined) formVersion++
        const saved = getItem<{ username?: unknown }>(key)
        const username =
          typeof saved?.username === 'string' ? saved.username : undefined
        // 两个字段同步恢复，避免在切换范围时把旧账号写入新键。
        restoringRememberedAccount = true
        try {
          rememberMe.value = username !== undefined
          passwordForm.username = username ?? props.defaultUsername
        } finally {
          restoringRememberedAccount = false
        }
      },
      { immediate: true, flush: 'sync' }
    )
  })

  // ===== 密码登录提交 =====
  const handlePasswordSubmit = () =>
    submitValidated('password', passwordFormRef, passwordForm, snapshot => {
      const proof = captchaProof.value
      emit('submit', {
        ...snapshot,
        ...(proof
          ? {
              captchaToken: proof.token,
              captchaTimestamp: proof.timestamp,
              captchaType: proof.type,
              captchaVerifiedBy: proof.verifiedBy,
            }
          : {}),
      })
    })

  // ===== 验证码表单 =====
  const captchaFormRef = ref<FormInst | null>(null)
  const captchaForm = reactive<CaptchaFormData>({ account: '', code: '' })
  const { countdown, start: startCountdown } = useSendCodeCountdown()

  const captchaRules = computed<FormRules>(() => ({
    account: createLoginRules(
      t('cl_phone', '手机号'),
      MOBILE_PATTERN,
      t('cl_phone_format', '手机号格式错误')
    ),
    code: [
      {
        required: true,
        message: t('cl_code_rule', '请输入验证码'),
        trigger: 'blur',
      },
    ],
  }))

  // ===== 人机验证 =====
  const captchaRef = ref<InstanceType<typeof C_Captcha>>()
  const captchaProof = shallowRef<CaptchaSuccessPayload>()
  const captchaValid = computed(() => Boolean(captchaProof.value))

  const handleCaptchaSuccess = (data: CaptchaSuccessPayload) => {
    captchaProof.value = data
  }
  const clearCaptchaProof = () => {
    captchaProof.value = undefined
  }
  const handleCaptchaChange = (valid: boolean) => {
    if (!valid) clearCaptchaProof()
  }

  const resetCaptcha = () => {
    clearCaptchaProof()
    captchaRef.value?.reset()
  }

  // 更换登录方式或验证开关会卸载旧挑战，凭据也随之失效。
  watch([activeTab, () => feat.value.captchaVerify], clearCaptchaProof, {
    flush: 'sync',
  })

  const handleCaptchaSubmit = () =>
    submitValidated('captcha', captchaFormRef, captchaForm, snapshot =>
      emit('captcha-submit', snapshot)
    )

  // ===== 发送验证码 =====
  const handleSendCode = () => {
    const account = captchaForm.account.trim()
    if (!MOBILE_PATTERN.test(account) || !startCountdown()) return
    emit('send-code', account)
  }

  // ===== 扫码登录 =====
  const qrcodeValue = computed(() => props.qrcodeUrl?.trim() ?? '')

  const handleQrcodeRefresh = () => {
    emit('qrcode-refresh')
  }

  // ===== 注册表单 =====
  const registerFormRef = ref<FormInst | null>(null)
  const registerForm = reactive<RegisterFormData>({
    phone: '',
    code: '',
    password: '',
    confirmPassword: '',
  })
  const { countdown: regCountdown, start: startRegCountdown } =
    useSendCodeCountdown()

  const registerRules = computed<FormRules>(() => ({
    phone: createLoginRules(
      t('cl_phone', '手机号'),
      MOBILE_PATTERN,
      t('cl_phone_format', '手机号格式错误')
    ),
    code: [
      {
        required: true,
        message: t('cl_code_rule', '请输入验证码'),
        trigger: 'blur',
      },
    ],
    password: createLoginRules(
      t('cl_password', '密码'),
      PASSWORD_PATTERN,
      t('cl_password_format', '密码必须包含大小写字母和数字，长度6-20位')
    ),
    confirmPassword: [
      {
        required: true,
        message: t('cl_confirm_pw_rule', '请再次输入密码'),
        trigger: 'blur',
      },
      {
        validator: (_rule: FormItemRule, value: string) => {
          if (value !== registerForm.password) {
            return new Error(t('cl_pw_mismatch', '两次密码输入不一致'))
          }
          return true
        },
        trigger: 'blur',
      },
    ],
  }))

  const handleRegSendCode = () => {
    const phone = registerForm.phone.trim()
    if (!MOBILE_PATTERN.test(phone) || !startRegCountdown()) return
    emit('register-send-code', phone)
  }

  const handleRegisterSubmit = () =>
    submitValidated('register', registerFormRef, registerForm, snapshot =>
      emit('register-submit', snapshot)
    )

  onUnmounted(() => {
    disposed = true
  })

  /** 登录和注册各自拥有倒计时。派发事件前先锁定按钮，防止同步回调重复触发。 */
  function useSendCodeCountdown() {
    const countdown = ref(0)
    let timer: ReturnType<typeof setInterval> | undefined
    const stop = () => {
      clearInterval(timer)
      timer = undefined
    }
    onUnmounted(stop)

    function start() {
      if (timer !== undefined) return false
      countdown.value = 60
      timer = setInterval(() => {
        countdown.value--
        if (countdown.value === 0) stop()
      }, 1000)
      return true
    }

    return { countdown, start }
  }

  // ===== 暴露方法给父组件 =====
  defineExpose({ resetCaptcha })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
