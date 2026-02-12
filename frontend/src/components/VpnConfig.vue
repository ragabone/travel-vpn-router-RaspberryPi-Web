<template>
  <v-card class="pa-6" elevation="2">
    <h2 class="text-h5 font-weight-bold mb-4">
      VPN Configuration
    </h2>

    <form @submit.prevent="submitForm">
      <!-- Private Key -->
      <div class="mb-3">
        <v-text-field
          v-model="privateKey"
          label="Private Key"
          variant="outlined"
          density="comfortable"
          :error-messages="privateKeyError ? [privateKeyError] : []"
          autocomplete="off"
        />
      </div>

      <!-- Peer Public Key -->
      <div class="mb-3">
        <v-text-field
          v-model="peerPublicKey"
          label="Peer Public Key"
          variant="outlined"
          density="comfortable"
          :error-messages="peerPublicKeyError ? [peerPublicKeyError] : []"
          autocomplete="off"
        />
      </div>

      <!-- Endpoint -->
      <div class="mb-3">
        <v-text-field
          v-model="endpoint"
          label="Endpoint"
          placeholder="uk-lon.surfshark.com:51820"
          variant="outlined"
          density="comfortable"
          :error-messages="endpointError ? [endpointError] : []"
        />
      </div>

      <!-- DNS 1 -->
      <div class="mb-3">
        <v-text-field
          v-model="dns1"
          label="DNS Server 1 (optional)"
          placeholder="1.1.1.1"
          variant="outlined"
          density="comfortable"
          :error-messages="dns1Error ? [dns1Error] : []"
        />
      </div>

      <!-- DNS 2 -->
      <div class="mb-4">
        <v-text-field
          v-model="dns2"
          label="DNS Server 2 (optional)"
          placeholder="1.0.0.1"
          variant="outlined"
          density="comfortable"
          :error-messages="dns2Error ? [dns2Error] : []"
        />
      </div>

      <!-- Submit -->
      <v-btn
        type="submit"
        color="primary"
        block
        size="large"
        rounded="lg"
        :loading="isSubmitting"
        :disabled="!!successMessage"
      >
        Apply VPN Configuration
      </v-btn>

      <!-- Alerts -->
      <v-alert
        v-if="successMessage"
        type="success"
        variant="tonal"
        class="mt-4"
      >
        {{ successMessage }}
      </v-alert>

      <v-alert
        v-if="errorMessage"
        type="error"
        variant="tonal"
        class="mt-4"
      >
        {{ errorMessage }}
      </v-alert>

      <v-alert
        v-if="!successMessage && !errorMessage"
        type="info"
        variant="text"
        class="mt-4 text-body-2"
      >
        DNS servers are optional. If left empty, safe defaults will be used.
      </v-alert>
    </form>
  </v-card>
</template>

<script setup>
import { ref } from "vue";
import { useForm, useField } from "vee-validate";

/* -------------------------
 * Validation helpers
 * ------------------------- */

const required = (value) =>
  !value || !String(value).trim()
    ? "This field is required"
    : true;

const validEndpoint = (value) => {
  if (!value) return "Endpoint is required";
  return /^[^:]+:\d+$/.test(value)
    || "Endpoint must be in host:port format";
};

const validIPv4 = (value) => {
  if (!value) return true; // optional
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(value)
    || "Enter a valid IPv4 address";
};

/* -------------------------
 * Form state
 * ------------------------- */

const successMessage = ref("");
const errorMessage = ref("");

const { handleSubmit, isSubmitting } = useForm();

/* -------------------------
 * Fields
 * ------------------------- */

const { value: privateKey, errorMessage: privateKeyError } =
  useField("private_key", required);

const { value: peerPublicKey, errorMessage: peerPublicKeyError } =
  useField("peer_public_key", required);

const { value: endpoint, errorMessage: endpointError } =
  useField("endpoint", validEndpoint);

const { value: dns1, errorMessage: dns1Error } =
  useField("dns1", validIPv4);

const { value: dns2, errorMessage: dns2Error } =
  useField("dns2", validIPv4);

/* -------------------------
 * Submit handler
 * ------------------------- */

const submitForm = handleSubmit(async (values) => {
  successMessage.value = "";
  errorMessage.value = "";

  const dns = [values.dns1, values.dns2].filter(Boolean);

  try {
    const payload = {
      private_key: values.private_key,
      peer_public_key: values.peer_public_key,
      endpoint: values.endpoint,
      ...(dns.length ? { dns } : {}),
    };

    const response = await fetch("/api/v1/wireguard/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Failed to apply VPN configuration");
    }

    successMessage.value =
      `VPN configuration applied successfully. Handshake age: ${data.handshake_seconds}s`;
  } catch (err) {
    console.error(err);
    errorMessage.value =
      err.message || "An unexpected error occurred";
  }
});
</script>
