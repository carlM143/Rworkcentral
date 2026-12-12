<script setup lang="ts">
import {
  UserRound,
  Mail,
  Phone,
  MapPin,
  CalendarDays,
  Check,
} from 'lucide-vue-next'

const { form } = useEmployeeForm()

const genderOptions = [
  {
    label: 'Male',
    value: 'Male',
  },
  {
    label: 'Female',
    value: 'Female',
  },
]

const civilStatusOptions = [
  'Single',
  'Married',
  'Widowed',
  'Separated',
]

const suffixOptions = [
  'Jr.',
  'Sr.',
  'II',
  'III',
  'IV',
]

const age = computed(() => {
  if (!form.value.birthDate) {
    return ''
  }

  const today = new Date()
  const birthDate = new Date(
    form.value.birthDate,
  )

  let calculatedAge =
    today.getFullYear() -
    birthDate.getFullYear()

  const monthDifference =
    today.getMonth() -
    birthDate.getMonth()

  if (
    monthDifference < 0 ||
    (
      monthDifference === 0 &&
      today.getDate() <
        birthDate.getDate()
    )
  ) {
    calculatedAge--
  }

  return calculatedAge >= 0
    ? calculatedAge
    : ''
})

// =========================
// PROFILE PHOTO PREVIEW
// The chosen photo replaces the icon in the circle, with a short
// water-fill loading animation while the image is read.
// The file itself is still sent on Save, as before.
// =========================

const photoUrl = ref<string | null>(null)
const photoLoading = ref(false)
const photoDone = ref(false)
const photoProgress = ref(0)
const photoName = ref('')
const photoSize = ref('')

let objectUrl: string | null = null
let runId = 0
let doneTimer: ReturnType<typeof setTimeout> | undefined

const releaseUrl = () => {
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = null
}

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** Accepts what the upload field may hold: a File, a list, or a saved photo URL. */
const pickPhoto = (value: unknown): File | string | null => {
  if (!value) return null
  if (Array.isArray(value)) return pickPhoto(value[0])
  if (typeof File !== 'undefined' && value instanceof File) return value
  if (typeof value === 'string') return /^(https?:|blob:|data:|\/)/.test(value) ? value : null
  if (typeof value === 'object' && value && 'url' in value) return pickPhoto((value as { url: unknown }).url)
  return null
}

/** Smoothly move the water level to `target` % over `ms`. */
const animateTo = (target: number, ms: number, id: number) =>
  new Promise<void>((resolve) => {
    const from = photoProgress.value
    const start = performance.now()
    const step = (now: number) => {
      if (id !== runId) return resolve()
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      photoProgress.value = from + (target - from) * eased
      if (t < 1) requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  })

const showPhoto = async (value: unknown) => {
  const id = ++runId
  clearTimeout(doneTimer)
  photoDone.value = false

  const photo = pickPhoto(value)

  if (!photo) {
    releaseUrl()
    photoUrl.value = null
    photoLoading.value = false
    return
  }

  // Saved photo (edit): show right away, no animation
  if (typeof photo === 'string') {
    releaseUrl()
    photoUrl.value = photo
    photoLoading.value = false
    return
  }

  if (!photo.type.startsWith('image/')) return

  releaseUrl()
  objectUrl = URL.createObjectURL(photo)
  photoUrl.value = objectUrl
  photoName.value = photo.name
  photoSize.value = sizeLabel(photo.size)
  photoProgress.value = 0
  photoLoading.value = true

  // Read the image while the water rises (about 1.3 s so it can be seen)
  const decode = (async () => {
    const img = new Image()
    img.src = objectUrl!
    try { await img.decode() } catch { /* still shown by <img> */ }
  })()

  await Promise.all([animateTo(88, 1000, id), decode])
  if (id !== runId) return
  await animateTo(100, 300, id)
  if (id !== runId) return

  photoLoading.value = false
  photoDone.value = true
  doneTimer = setTimeout(() => { photoDone.value = false }, 1400)
}

watch(
  () => form.value.profilePhoto,
  value => { void showPhoto(value) },
  { immediate: true },
)

onBeforeUnmount(() => {
  runId++
  clearTimeout(doneTimer)
  releaseUrl()
})

const fullName = computed(() => {
  return [
    form.value.firstName,
    form.value.middleName,
    form.value.lastName,
    form.value.suffix,
  ]
    .filter(Boolean)
    .join(' ')
})
</script>

<template>
  <FormSection
    title="Personal Information"
    description="Enter the employee's basic personal and contact information."
    :icon="UserRound"
  >
    <div class="personal-layout">

      <!-- ========================= -->
      <!-- LEFT PROFILE -->
      <!-- ========================= -->
      <aside class="profile-column">
        <div class="profile-preview">
          <div
            class="profile-avatar"
            :class="{
              'has-photo': photoUrl,
              'is-loading': photoLoading,
              'is-done': photoDone,
            }"
          >
            <Transition name="photo-swap" mode="out-in">
              <img
                v-if="photoUrl"
                :key="photoUrl"
                :src="photoUrl"
                alt="Employee photo preview"
                class="avatar-image"
              >
              <UserRound v-else :size="32" />
            </Transition>

            <!-- Water filling the circle, with percent -->
            <div v-if="photoLoading" class="avatar-water-box" aria-hidden="true">
              <div class="water" :style="{ height: `${photoProgress}%` }">
                <svg class="wave wave-back" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 12 Q 150 0 300 12 T 600 12 T 900 12 T 1200 12 V24 H0 Z" />
                </svg>
                <svg class="wave wave-front" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 12 Q 150 0 300 12 T 600 12 T 900 12 T 1200 12 V24 H0 Z" />
                </svg>
              </div>
              <span class="avatar-percent">{{ Math.round(photoProgress) }}%</span>
            </div>

            <!-- Done check -->
            <Transition name="pop">
              <span v-if="photoDone" class="avatar-check">
                <Check :size="13" :stroke-width="3" />
              </span>
            </Transition>
          </div>

          <strong>
            {{
              fullName ||
              'New Employee'
            }}
          </strong>

          <span>
            Employee Profile
          </span>
        </div>

        <div class="photo-upload" :class="{ busy: photoLoading }">
          <AppFileUpload
            v-model="form.profilePhoto"
            label="Profile Photo"
            description="Upload JPG or PNG employee photo."
            accept=".jpg,.jpeg,.png"
            :max-size-mb="5"
          />

          <!-- Loading card over the upload box: water rises as it loads -->
          <Transition name="fade-card">
            <div v-if="photoLoading" class="upload-card" role="status" aria-live="polite">
              <div class="water" :style="{ height: `${photoProgress}%` }" aria-hidden="true">
                <svg class="wave wave-back" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 12 Q 150 0 300 12 T 600 12 T 900 12 T 1200 12 V24 H0 Z" />
                </svg>
                <svg class="wave wave-front" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 12 Q 150 0 300 12 T 600 12 T 900 12 T 1200 12 V24 H0 Z" />
                </svg>
              </div>
              <div class="upload-thumb">
                <img v-if="photoUrl" :src="photoUrl" alt="">
              </div>
              <div class="upload-meta">
                <strong>Uploading photo… {{ Math.round(photoProgress) }}%</strong>
                <small>{{ photoName }} · {{ photoSize }}</small>
              </div>
            </div>
          </Transition>
        </div>

        <div class="photo-note">
          Recommended square image with a clear
          employee photo.
        </div>
      </aside>

      <!-- ========================= -->
      <!-- RIGHT FORM -->
      <!-- ========================= -->
      <div class="personal-form">

        <!-- NAME -->
        <div class="form-grid name-grid">

          <div class="form-field">
            <label class="field-label">
              First Name
              <span>*</span>
            </label>

            <AppInput
              v-model="form.firstName"
              placeholder="Enter first name"
            />
          </div>

          <div class="form-field">
            <label class="field-label">
              Middle Name
            </label>

            <AppInput
              v-model="form.middleName"
              placeholder="Enter middle name"
            />
          </div>

          <div class="form-field">
            <label class="field-label">
              Last Name
              <span>*</span>
            </label>

            <AppInput
              v-model="form.lastName"
              placeholder="Enter last name"
            />
          </div>

          <div class="form-field suffix-field">
            <label class="field-label">
              Suffix
            </label>

            <AppSelect
              v-model="form.suffix"
              :options="suffixOptions"
              placeholder="None"
            />
          </div>

        </div>

        <!-- PERSONAL DETAILS -->
        <div class="form-grid personal-details-grid">

          <AppDateInput
            v-model="form.birthDate"
            label="Birth Date"
            required
          />

          <div class="form-field">
            <label class="field-label">
              Age
            </label>

            <div class="age-input">
              <CalendarDays :size="16" />

              <span v-if="age">
                {{ age }} years old
              </span>

              <span
                v-else
                class="placeholder"
              >
                Auto-calculated
              </span>
            </div>
          </div>

          <div class="form-field">
            <label class="field-label">
              Civil Status
            </label>

            <AppSelect
              v-model="form.civilStatus"
              :options="civilStatusOptions"
              placeholder="Select civil status"
            />
          </div>

        </div>

        <!-- GENDER -->
        <div class="form-field gender-field">
          <AppRadioGroup
            v-model="form.gender"
            label="Gender"
            :options="genderOptions"
          />
        </div>

        <!-- CONTACT -->
        <div class="section-divider">
          <div class="divider-icon">
            <Mail :size="16" />
          </div>

          <div>
            <strong>
              Contact Information
            </strong>

            <span>
              Employee email, mobile number and
              residential address.
            </span>
          </div>
        </div>

        <div class="form-grid contact-grid">

          <div class="form-field">
            <label class="field-label">
              Email Address
              <span>*</span>
            </label>

            <div class="input-with-icon">
              <Mail :size="16" />

              <AppInput
                v-model="form.email"
                placeholder="employee@example.com"
              />
            </div>
          </div>

          <div class="form-field">
            <label class="field-label">
              Mobile Number
            </label>

            <div class="input-with-icon">
              <Phone :size="16" />

              <AppInput
                v-model="form.mobileNumber"
                placeholder="09XX XXX XXXX"
              />
            </div>
          </div>

        </div>

        <!-- ADDRESS -->
        <div class="address-field">
          <div class="address-label">
            <MapPin :size="15" />

            <label>
              Residential Address
              <span>*</span>
            </label>
          </div>

          <AppTextarea
            v-model="form.address"
            placeholder="House/Unit No., Street, Barangay, City/Municipality, Province"
            :rows="3"
            :maxlength="255"
          />
        </div>

      </div>
    </div>
  </FormSection>
</template>

<style scoped>
.personal-layout {
  display: grid;

  grid-template-columns:
    230px minmax(0, 1fr);

  gap: 24px;
}

/* =========================
   PROFILE
========================= */

.profile-column {
  padding-right: 22px;

  border-right:
    1px solid var(--border-soft);
}

.profile-preview {
  display: flex;
  flex-direction: column;
  align-items: center;

  margin-bottom: 18px;

  text-align: center;
}

.profile-avatar {
  display: flex;

  width: 82px;
  height: 82px;

  align-items: center;
  justify-content: center;

  margin-bottom: 11px;

  border:
    1px solid var(--border);

  border-radius: 50%;

  background:
    var(--primary-soft);

  color:
    var(--primary);
}

.profile-avatar {
  position: relative;
  overflow: visible;
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.profile-avatar.has-photo {
  border-color: transparent;
  background: var(--bg-card-soft);
  box-shadow: 0 6px 18px rgba(16, 24, 40, 0.18);
}

.profile-avatar.is-done {
  animation: avatar-bump 0.45s ease;
}

.avatar-image {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  transition: filter 0.35s ease, opacity 0.35s ease;
}

.profile-avatar.is-loading .avatar-image {
  filter: blur(3px) saturate(0.7);
  opacity: 0.55;
}

.avatar-water-box {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 50%;
}

.avatar-percent {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
}

.avatar-check {
  position: absolute;
  right: 0;
  bottom: 2px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 2px solid var(--bg-card);
  border-radius: 50%;
  background: var(--green);
  color: #fff;
}

@keyframes avatar-bump {
  0% { transform: scale(1); }
  40% { transform: scale(1.07); }
  100% { transform: scale(1); }
}

/* Upload box + loading card */
.photo-upload {
  position: relative;
}

/* Small text inside the upload box: at least 11px so it is readable */
.photo-upload :deep(*) {
  font-size: max(11px, 1em);
}

.upload-card {
  position: absolute;
  top: 22px;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--primary) 45%, var(--border));
  border-radius: 10px;
  background: var(--bg-card);
}

.upload-card .water {
  border-radius: 0 0 9px 9px;
}

/* WATER: rises from the bottom with moving waves (card and avatar) */
.water {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 0;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--primary) 30%, transparent),
    color-mix(in srgb, var(--primary) 48%, transparent)
  );
  pointer-events: none;
}

.wave {
  position: absolute;
  bottom: calc(100% - 1px);
  left: 0;
  width: 200%;
  height: 18px;
}

.wave path {
  fill: color-mix(in srgb, #6aa2ff 45%, transparent);
}

.wave-back {
  opacity: 0.55;
  animation: wave-move 2.2s linear infinite reverse;
}

.wave-front {
  animation: wave-move 1.4s linear infinite;
}

.avatar-water-box .wave {
  height: 12px;
}

@keyframes wave-move {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}

.upload-card > :not(.water) {
  position: relative;
  z-index: 1;
}

.upload-thumb {
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 8px;
  background: var(--bg-card-soft);
}

.upload-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(1.5px);
}

.upload-meta {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}

.upload-meta strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 650;
}

.upload-meta small {
  overflow: hidden;
  color: var(--text-muted);
  font-size: 11px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* transitions */
.photo-swap-enter-active,
.photo-swap-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.photo-swap-enter-from,
.photo-swap-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

.pop-enter-active {
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
}

.pop-leave-active {
  transition: opacity 0.3s ease;
}

.pop-enter-from {
  opacity: 0;
  transform: scale(0.3);
}

.pop-leave-to {
  opacity: 0;
}

.fade-card-enter-active,
.fade-card-leave-active {
  transition: opacity 0.2s ease;
}

.fade-card-enter-from,
.fade-card-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .wave,
  .profile-avatar.is-done {
    animation: none;
  }
}

.profile-preview strong {
  max-width: 190px;

  overflow: hidden;

  color:
    var(--text-primary);

  font-size: 14px;
  font-weight: 700;

  white-space: nowrap;
  text-overflow: ellipsis;
}

.profile-preview span {
  margin-top: 3px;

  color:
    var(--text-muted);

  font-size: 11px;
}

.photo-note {
  margin-top: 9px;

  color:
    var(--text-muted);

  font-size: 11px;
  line-height: 1.5;

  text-align: center;
}

/* =========================
   FORM
========================= */

.personal-form {
  min-width: 0;
}

.form-grid {
  display: grid;

  gap: 14px;
}

.name-grid {
  grid-template-columns:
    repeat(3, minmax(0, 1fr))
    110px;
}

.personal-details-grid {
  grid-template-columns:
    repeat(3, minmax(0, 1fr));

  margin-top: 17px;
}

.contact-grid {
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
}

.form-field {
  min-width: 0;
}

.field-label {
  display: block;

  margin-bottom: 7px;

  color:
    var(--text-secondary);

  font-size: 12px;
  font-weight: 600;
}

.field-label span {
  color:
    var(--red);
}

/* =========================
   AGE
========================= */

.age-input {
  display: flex;

  width: 100%;
  height: 40px;

  align-items: center;
  gap: 8px;

  padding: 0 12px;

  border:
    1px solid var(--border);

  border-radius: 8px;

  background:
    var(--bg-card-soft);

  color:
    var(--text-primary);

  font-size: 13px;
}

.age-input svg {
  color:
    var(--text-muted);
}

.age-input .placeholder {
  color:
    var(--text-muted);
}

/* =========================
   GENDER
========================= */

.gender-field {
  margin-top: 17px;
}

/* =========================
   DIVIDER
========================= */

.section-divider {
  display: flex;

  align-items: center;
  gap: 10px;

  margin:
    24px 0 16px;

  padding-top: 18px;

  border-top:
    1px solid var(--border-soft);
}

.divider-icon {
  display: flex;

  width: 30px;
  height: 30px;

  flex-shrink: 0;

  align-items: center;
  justify-content: center;

  border-radius: 8px;

  background:
    var(--primary-soft);

  color:
    var(--primary);
}

.section-divider strong,
.section-divider span {
  display: block;
}

.section-divider strong {
  color:
    var(--text-primary);

  font-size: 13px;
  font-weight: 650;
}

.section-divider span {
  margin-top: 2px;

  color:
    var(--text-muted);

  font-size: 11px;
}

/* =========================
   ICON INPUT
========================= */

.input-with-icon {
  position: relative;
}

.input-with-icon > svg {
  position: absolute;

  top: 50%;
  left: 12px;

  z-index: 2;

  transform:
    translateY(-50%);

  color:
    var(--text-muted);

  pointer-events: none;
}

.input-with-icon :deep(.app-input) {
  padding-left: 38px;
}

/* =========================
   ADDRESS
========================= */

.address-field {
  margin-top: 17px;
}

.address-label {
  display: flex;

  align-items: center;
  gap: 6px;

  margin-bottom: 7px;

  color:
    var(--text-secondary);
}

.address-label svg {
  color:
    var(--text-muted);
}

.address-label label {
  font-size: 12px;
  font-weight: 600;
}

.address-label span {
  color: var(--red);
}

/* =========================
   RESPONSIVE
========================= */

@media (max-width: 1150px) {
  .name-grid {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }

  .suffix-field {
    max-width: none;
  }

  .personal-details-grid {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 850px) {
  .personal-layout {
    grid-template-columns: 1fr;
  }

  .profile-column {
    padding-right: 0;
    padding-bottom: 22px;

    border-right: 0;

    border-bottom:
      1px solid var(--border-soft);
  }

  .profile-column {
    max-width: 400px;

    margin: 0 auto;

    width: 100%;
  }
}

@media (max-width: 600px) {
  .name-grid,
  .personal-details-grid,
  .contact-grid {
    grid-template-columns: 1fr;
  }
}
</style>