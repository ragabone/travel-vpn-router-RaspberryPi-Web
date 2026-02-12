<template>
  <!-- Top Bar -->
  <v-app-bar color="primary" prominent class="mb-6">
    <v-container class="d-flex align-center">
      <div class="text-h6 font-weight-bold text-white"></div>
      <v-tooltip text="Home">
        <template v-slot:activator="{ props }">
          <v-btn
            width="40"
            aspect-ratio="1/1"
            cover
            v-bind="props"
            href="https://pidevelop.com"
            target="_blank"
            ><v-img
              :width="40"
              aspect-ratio="1/1"
              cover
              :src="headerIcon"
            ></v-img
          ></v-btn>
        </template>
      </v-tooltip>
      <v-card density="compact" color="primary" flat
        ><div v-if="!isMobile">
          <v-card-title>Freelance Raspberry Pi Developer</v-card-title
          ><v-card-subtitle>Hardware and Software Design</v-card-subtitle>
        </div>
        <div v-else>
          <div class="text-caption font-weight-medium">
            Raspberry Pi Freelancer
          </div>
          <div class="text-caption">Hardware/Software</div>
        </div>
      </v-card>
      <v-spacer />
      <v-tooltip text="linkedIn">
        <template v-slot:activator="{ props }">
          <v-btn
            width="40"
            aspect-ratio="1/1"
            cover
            v-bind="props"
            href="https://www.linkedin.com/in/jamesmcgloin/"
            target="_blank"
            ><v-img
              :width="30"
              aspect-ratio="1/1"
              cover
              :src="headerLinkedInIcon"
            ></v-img
          ></v-btn>
        </template>
      </v-tooltip>
      <v-tooltip text="Github">
        <template v-slot:activator="{ props }">
          <v-btn
            width="40"
            aspect-ratio="1/1"
            cover
            v-bind="props"
            href="https://github.com/ragabone"
            target="_blank"
            ><v-img
              :width="30"
              aspect-ratio="1/1"
              cover
              :src="headerGithubIcon"
            ></v-img
          ></v-btn>
        </template>
      </v-tooltip>
    </v-container>
  </v-app-bar>
</template>
<script setup>
import headerGithubIcon from "@/assets/github.png";
import headerLinkedInIcon from "@/assets/linkedIn.png";
import headerIcon from "@/assets/blueberry.png";
import { useDisplay } from "vuetify";

const { smAndDown, xs } = useDisplay();
const isMobile = smAndDown;
const isXsMobile = xs;
</script>