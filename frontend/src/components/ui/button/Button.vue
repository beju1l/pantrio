<script setup lang="ts">
import { Primitive, type PrimitiveProps } from "reka-ui";
interface ButtonProps extends PrimitiveProps {
  variant?: "default" | "soft" | "icon" | "danger";
}
withDefaults(defineProps<ButtonProps>(), { as: "button", variant: "default" });
</script>
<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    data-slot="button"
    class="btn"
    :class="variant"
    ><slot
  /></Primitive>
</template>
