<template>
    <!-- Footer -->
    <v-footer color="surface" class="py-4">
      <v-container class="text-center text-caption">
        © {{ new Date().getFullYear() }} PiDevelopment — All rights reserved.
        <v-btn
          class="text-none"
          color="primary"
          variant="text"
          href="mailto:james@pidevelop.com"
        >
          contact: {{ businessEmail }}
        </v-btn>
      </v-container>
    </v-footer>
  </template>
  <script setup>
  const businessEmail = "james@pidevelop.com";
  </script>