<template>
  <v-app>
    <TopBar />
    <v-container fluid class="py-6 mt-12">
      
    </v-container>
    
    <div>
      <v-container fluid class="d-flex align-center justify-center">
        <VpnConfig />
      </v-container>
    </div>
    <Footer />
  </v-app>
</template>
<script setup>

// Optional: replace with your actual top bar component
import TopBar from "@/components/TopBar.vue";
import Footer from "@/components/Footer.vue";
import VpnConfig from "@/components/VpnConfig.vue";

import { useDisplay } from "vuetify";

const { smAndDown, xs } = useDisplay();
const isMobile = smAndDown;
const isXsMobile = xs;
</script>