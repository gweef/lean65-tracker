/**
 * Application-wide constants, storage keys, and templates.
 */

export const SCHEMA_VERSION = 6;

/** Default Google Gemini model used for food calorie analysis */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/** Built-in selectable Gemini models in Settings */
export const PRESET_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
];

/** LocalStorage key registry */
export const STORAGE_KEYS = {
  LOCAL_GUEST_DATA: 'lean65_local_guest_data_v6',
  CUSTOM_FB_CONFIG: 'lean65_custom_fb_config',
  CUSTOM_GEMINI_KEY: 'lean65_custom_gemini_key',
  CUSTOM_GEMINI_MODEL: 'lean65_custom_gemini_model',
  USE_REDIRECT_AUTH: 'lean65_use_redirect',
  USER_CACHE_PREFIX: 'lean65_user_cache_',
};

/** Multi-User Firestore Security Rules template for one-click copy */
export const FIRESTORE_MULTI_USER_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /artifacts/{appId}/users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}`;

/** Default workout planner configuration for newly onboarded users */
export const DEFAULT_WORKOUT_CONFIG = {
  equipment: ['bodyweight', 'dumbbell', 'kettlebell', 'band'],
  constraints: ['pm25_indoor'],
  days: 4,
};
