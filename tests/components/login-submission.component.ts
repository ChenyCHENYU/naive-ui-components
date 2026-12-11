import { beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { ElCheckbox, ElDivider, ElTooltip } from 'element-plus'
import C_Login from '../../src/components/C_Login/index.vue'
import C_Captcha from '../../src/components/C_Captcha/index.vue'

type Mode = 'password' | 'captcha' | 'register'
const forms: { validate: ReturnType<typeof vi.fn> }[] = []
const FormStub = defineComponent({
  setup(_props, { slots, expose }) {
    const validate = vi.fn(async () => undefined)
    forms.push({ validate })
    expose({ validate })
    return () => h('form', slots.default?.())
  },
})
const InputStub = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup(props, { emit, attrs }) {
    return () =>
      h('input', {
        ...attrs,
        value: props.modelValue,
        onInput: (event: Event) =>
          emit('update:modelValue', (event.target as HTMLInputElement).value),
      })
  },
})
const ButtonStub = defineComponent({
  props: ['disabled', 'loading'],
  setup(props, { slots }) {
    return () =>
      h(
        'button',
        { disabled: props.disabled || props.loading },
        slots.default?.()
      )
  },
})

const stubs = {
  ElForm: FormStub,
  ElFormItem: { template: '<div><slot /></div>' },
  ElInput: InputStub,
  ElButton: ButtonStub,
  ElText: { template: '<span><slot /></span>' },
  C_Captcha: true,
  C_QRCode: true,
}

beforeEach(() => {
  forms.length = 0
})

async function enterMode(wrapper: VueWrapper, mode: Mode) {
  if (mode === 'captcha')
    await wrapper.get('.c-login__mode-btn').trigger('click')
  if (mode === 'register')
    await wrapper.get('.c-login__register-link').trigger('click')
}

async function prepare(mode: Mode) {
  const wrapper = mount(C_Login, {
    props: {
      features: {
        captchaVerify: false,
        qrcodeLogin: false,
        socialLogin: false,
        rememberMe: false,
      },
    },
    global: { stubs },
  })
  await enterMode(wrapper, mode)
  const formIndex = { password: 0, captcha: 1, register: 2 }[mode]
  const inputs = wrapper.findAll('form')[formIndex].findAll('input')
  await Promise.all(
    inputs.map((input, index) => input.setValue(`field-${index}`))
  )
  return {
    wrapper,
    inputs,
    form: forms[formIndex],
    event: {
      password: 'submit',
      captcha: 'captcha-submit',
      register: 'register-submit',
    }[mode],
  }
}

test('changing the storage key restores only that scope and discards earlier validation', async () => {
  const keyA = 'login-scope-A'
  const keyB = 'login-scope-B'
  const emptyKey = 'login-scope-empty'
  const recordA = JSON.stringify({ username: 'account-a', extra: true })
  const recordB = JSON.stringify({ username: 'account-b', extra: true })
  localStorage.setItem(keyA, recordA)
  localStorage.setItem(keyB, recordB)
  const wrapper = mount(C_Login, {
    props: {
      storageKey: keyA,
      defaultUsername: 'default-account',
      features: {
        captchaVerify: false,
        qrcodeLogin: false,
        socialLogin: false,
        rememberMe: true,
      },
    },
    global: { stubs, components: { ElCheckbox, ElDivider, ElTooltip } },
  })
  const account = wrapper.get<HTMLInputElement>('form input')
  try {
    await flushPromises()
    expect(account.element.value).toBe('account-a')
    let finishValidation!: () => void
    forms[0].validate.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishValidation = resolve
        })
    )
    await wrapper.get('.c-login__submit-btn').trigger('click')

    await wrapper.setProps({ storageKey: keyB })
    expect(account.element.value).toBe('account-b')
    expect(localStorage.getItem(keyB)).toBe(recordB)
    await wrapper.setProps({ storageKey: keyA })
    expect(account.element.value).toBe('account-a')
    expect(localStorage.getItem(keyA)).toBe(recordA)
    finishValidation()
    await flushPromises()
    expect(wrapper.emitted('submit')).toBeUndefined()

    await wrapper.setProps({ storageKey: keyB })
    await account.setValue('edited-b')
    expect(localStorage.getItem(keyB)).toBe('{"username":"edited-b"}')
    expect(localStorage.getItem(keyA)).toBe(recordA)

    await wrapper.setProps({ storageKey: emptyKey })
    expect(account.element.value).toBe('default-account')
    await account.setValue('temporary')
    expect(localStorage.getItem(emptyKey)).toBeNull()
    expect(localStorage.getItem(keyB)).toBe('{"username":"edited-b"}')
  } finally {
    wrapper.unmount()
    for (const key of [keyA, keyB, emptyKey]) localStorage.removeItem(key)
  }
})

test.each(['password', 'captcha', 'register'] as const)(
  '%s submission locks validation and allows a clean retry after rejection',
  async mode => {
    const { wrapper, inputs, form, event } = await prepare(mode)
    let reject!: (error: Error) => void
    form.validate.mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail
        })
    )
    await wrapper.get('.c-login__submit-btn').trigger('click')
    await inputs.at(-1)!.trigger('keyup', { key: 'Enter' })
    expect(form.validate).toHaveBeenCalledTimes(1)
    expect(
      wrapper.get('.c-login__submit-btn').attributes('disabled')
    ).toBeDefined()
    reject(new Error('invalid'))
    await flushPromises()
    expect(wrapper.emitted(event)).toBeUndefined()
    expect(
      wrapper.get('.c-login__submit-btn').attributes('disabled')
    ).toBeUndefined()
    await wrapper.get('.c-login__submit-btn').trigger('click')
    await flushPromises()
    expect(wrapper.emitted(event)).toHaveLength(1)
  }
)

test.each(
  (['password', 'captcha', 'register'] as const).flatMap(mode =>
    (['loading', 'disabled', 'unmount', 'edit', 'switch'] as const).map(
      reason => ({ mode, reason })
    )
  )
)('$mode validation cannot publish after $reason', async ({ mode, reason }) => {
  const { wrapper, inputs, form, event } = await prepare(mode)
  let resolve!: () => void
  form.validate.mockImplementationOnce(
    () =>
      new Promise<void>(done => {
        resolve = done
      })
  )
  await wrapper.get('.c-login__submit-btn').trigger('click')
  if (reason === 'loading') await wrapper.setProps({ loading: true })
  if (reason === 'disabled') await wrapper.setProps({ submitDisabled: true })
  if (reason === 'edit') await inputs[0].setValue('changed while validating')
  if (reason === 'switch') {
    if (mode === 'password') {
      await enterMode(wrapper, 'captcha')
      await wrapper.get('.c-login__back-btn').trigger('click')
    } else {
      await wrapper.get('.c-login__back-btn').trigger('click')
      await enterMode(wrapper, mode)
    }
  }
  if (reason === 'unmount') wrapper.unmount()
  resolve()
  await flushPromises()
  expect(wrapper.emitted(event)).toBeUndefined()
})

test.each(['password', 'captcha'] as const)(
  'default human verification applies only to password mode (%s)',
  async mode => {
    const { wrapper, form, event } = await prepare(mode)
    await wrapper.setProps({
      features: {
        captchaVerify: true,
        qrcodeLogin: false,
        socialLogin: false,
        rememberMe: false,
      },
    })
    await wrapper.get('.c-login__submit-btn').trigger('click')
    await flushPromises()
    if (mode === 'captcha') {
      expect(form.validate).toHaveBeenCalledOnce()
      expect(wrapper.emitted(event)).toHaveLength(1)
    } else {
      expect(form.validate).not.toHaveBeenCalled()
      expect(wrapper.emitted(event)).toBeUndefined()
    }
  }
)

test('changing login mode requires a fresh proof for the remounted password challenge', async () => {
  const { wrapper, event } = await prepare('password')
  try {
    await wrapper.setProps({
      features: { captchaVerify: true, qrcodeLogin: false },
    })
    const proof = {
      token: 'proof-1',
      timestamp: 1,
      type: 'puzzle-captcha',
      verifiedBy: 'server',
    } as const
    wrapper.getComponent(C_Captcha).vm.$emit('success', proof)
    await flushPromises()
    await wrapper.get('.c-login__submit-btn').trigger('click')
    await flushPromises()
    expect(wrapper.emitted(event)?.[0]?.[0]).toMatchObject({
      captchaToken: proof.token,
      captchaTimestamp: proof.timestamp,
      captchaType: proof.type,
      captchaVerifiedBy: proof.verifiedBy,
    })

    await enterMode(wrapper, 'captcha')
    await wrapper.get('.c-login__back-btn').trigger('click')
    expect(
      wrapper.get('.c-login__submit-btn').attributes('disabled')
    ).toBeDefined()
    await wrapper.get('.c-login__submit-btn').trigger('click')
    await flushPromises()
    expect(wrapper.emitted(event)).toHaveLength(1)
  } finally {
    wrapper.unmount()
  }
})
