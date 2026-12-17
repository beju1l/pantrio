<script setup lang="ts">
import { CookingPot } from "lucide-vue-next";
defineProps<{ r?: any }>();
</script>
<template>
  <div class="photo" :class="'palette' + (r?.title?.length % 4 || 0)">
    <img v-if="r?.photo" :src="r.photo" referrerpolicy="no-referrer" alt="" />
    <div
      v-else-if="r?.tile != null"
      class="tile"
      :class="{ more: r.tile >= 16 }"
      :style="{
        backgroundPosition:
          ((r.tile % 4) * 100) / 3 +
          '% ' +
          (r.tile >= 16
            ? Math.floor((r.tile - 16) / 4) * 20
            : (Math.floor(r.tile / 4) * 100) / 3) +
          '%',
      }"
    />
    <CookingPot v-else />
  </div>
</template>
