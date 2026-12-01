<script setup lang="ts">
import type { IntegrationItem } from '~/types/integrations'

defineOptions({
  name: 'IntegrationsFuture',
})

const futureScope: IntegrationItem[] = [
  {
    id: 'mqtt-coap',
    name: 'MQTT & CoAP Protocols',
    eyebrow: 'FUTURE // PUB-SUB PROTOCOL',
    category: 'Protocol',
    description: 'Broker-based update notifications and lightweight binary transport for low-bandwidth constrained IoT nodes.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'MQTT v5 Broker Integration',
    icon: 'i-lucide-radio-receiver',
    iconColor: 'text-warning',
  },
  {
    id: 'lorawan',
    name: 'LoRaWAN LPWAN Networks',
    eyebrow: 'FUTURE // LONG-RANGE OTA',
    category: 'Network',
    description: 'Fragmented delta firmware distribution over low-power long-range LoRaWAN radio links.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'FUOTA Delta Protocol',
    icon: 'i-lucide-wifi-off',
    iconColor: 'text-warning',
  },
  {
    id: 'cellular',
    name: 'Cellular IoT (NB-IoT / LTE-M)',
    eyebrow: 'SUPPORTED // CELLULAR CONNECTIVITY',
    category: 'Cellular',
    description: 'Direct cellular-connected hardware deployments with bandwidth-optimized binary chunking.',
    status: 'supported',
    statusLabel: 'Supported',
    methodOrTech: 'SIMCOM & Quectel Modems',
    icon: 'i-lucide-signal',
    iconColor: 'text-warning',
  },
  {
    id: 'linux-gateways',
    name: 'Linux Embedded Gateways',
    eyebrow: 'FUTURE // EDGE COMPUTING',
    category: 'OS',
    description: 'Yocto / Debian Linux gateway firmware update management through dual-copy system image utilities.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'RAUC / Mender Client',
    icon: 'i-lucide-terminal-square',
    iconColor: 'text-warning',
  },
  {
    id: 'ci-cd',
    name: 'CI/CD Integration',
    eyebrow: 'FUTURE // AUTOMATED PIPELINES',
    category: 'DevOps',
    description: 'Automated firmware build, binary signing, and release publishing from GitHub Actions and GitLab CI.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'GitHub Actions / GitLab CI',
    icon: 'i-lucide-git-branch',
    iconColor: 'text-warning',
  },
  {
    id: 'round-robin-ota',
    name: 'Round-Robin OTA',
    eyebrow: 'FUTURE // DISTRIBUTED DELIVERY',
    category: 'Orchestration',
    description: 'Sequential fleet update scheduling across device groups to balance server bandwidth and avoid network congestion.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'Rotating Queue Scheduler',
    icon: 'i-lucide-rotate-cw',
    iconColor: 'text-warning',
  },
  {
    id: 'rollout-strategies',
    name: 'Staged & Canary Rollouts',
    eyebrow: 'TESTING // DEPLOYMENT CONTROL',
    category: 'Orchestration',
    description: 'Configurable Immediate, Canary, Gradual percentage waves, and Scheduled maintenance window deployments.',
    status: 'planned',
    statusLabel: 'Testing',
    methodOrTech: 'Canary / Phased / Scheduled',
    icon: 'i-lucide-layers',
    iconColor: 'text-warning',
  },
  {
    id: 'delta-patching',
    name: 'Binary Delta Updates',
    eyebrow: 'FUTURE // BANDWIDTH SAVER',
    category: 'Optimization',
    description: 'Transmit only compressed byte-level binary diffs instead of full firmware images to cut data usage by up to 80%.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'bsdiff / HDiffPatch Engine',
    icon: 'i-lucide-file-diff',
    iconColor: 'text-warning',
  },
  {
    id: 'auto-rollback',
    name: 'Health Checks & Rollback',
    eyebrow: 'SUPPORTED // FAIL-SAFE RECOVERY',
    category: 'Reliability',
    description: 'Automated post-boot diagnostics and watchdog verification that revert failed flashes to the last known good partition.',
    status: 'supported',
    statusLabel: 'Supported',
    methodOrTech: 'A/B Partition Watchdog',
    icon: 'i-lucide-undo-2',
    iconColor: 'text-warning',
  },
  {
    id: 'firmware-signing',
    name: 'Cryptographic Code Signing',
    eyebrow: 'SUPPORTED // ZERO-TRUST SECURITY',
    category: 'Security',
    description: 'End-to-end asymmetric signature verification on-device prior to flashing to prevent tampered firmware execution.',
    status: 'supported',
    statusLabel: 'Supported',
    methodOrTech: 'ECDSA P-256 / Ed25519',
    icon: 'i-lucide-shield-check',
    iconColor: 'text-warning',
  },
  {
    id: 'peer-mesh-ota',
    name: 'P2P & Local Mesh Relay',
    eyebrow: 'FUTURE // EDGE DISTRIBUTION',
    category: 'Network',
    description: 'Gateway nodes cache firmware locally and propagate updates across ESP-NOW or BLE Mesh subnets without cloud calls.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'ESP-NOW / BLE Mesh Relay',
    icon: 'i-lucide-share-2',
    iconColor: 'text-warning',
  },
  {
    id: 'fleet-telemetry',
    name: 'Rollout Telemetry & Webhooks',
    eyebrow: 'FUTURE // OBSERVABILITY',
    category: 'Monitoring',
    description: 'Real-time flash progress tracking, failure error codes, and webhook alerts to Slack, Discord, or PagerDuty.',
    status: 'planned',
    statusLabel: 'Planned',
    methodOrTech: 'Event Streams & Webhooks',
    icon: 'i-lucide-activity',
    iconColor: 'text-warning',
  },
]
</script>

<template>
  <section aria-labelledby="integrations-future-heading" class="flex flex-col gap-6">
    <div class="flex flex-col items-start gap-2">
      <UBadge color="warning" variant="subtle" size="sm" class="rounded-xs font-mono text-xs font-semibold uppercase">
        04 // ARCHITECTURE EXTENSIONS
      </UBadge>
      <h2 id="integrations-future-heading" class="font-sans text-3xl font-bold tracking-tight text-highlighted sm:text-4xl">
        Future Possibilities &
      </h2>
      <p class="font-sans text-sm text-muted">
        The documented core implementation targets ESP32/ESP8266 REST/HTTPS delivery. The protocols below represent future extension directions.
      </p>
    </div>

    <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
      <div class="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
        <div
          v-for="item in futureScope"
          :key="item.id"
          class="flex flex-col justify-between gap-3 bg-default p-4.5 opacity-90 transition-colors hover:bg-elevated/40"
        >
          <div class="flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <div class="flex size-7 items-center justify-center rounded-xs border border-default bg-elevated/60">
                  <UIcon :name="item.icon" class="size-3.5" :class="item.iconColor" aria-hidden="true" />
                </div>
                <span class="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
                  {{ item.eyebrow }}
                </span>
              </div>

              <UBadge color="warning" variant="subtle" size="xs" class="rounded-xs font-mono text-[10px]">
                {{ item.statusLabel }}
              </UBadge>
            </div>

            <div class="flex flex-col gap-1">
              <h3 class="font-sans text-sm font-bold text-highlighted sm:text-base">
                {{ item.name }}
              </h3>
              <p class="font-sans text-xs leading-relaxed text-muted">
                {{ item.description }}
              </p>
            </div>
          </div>

          <div class="mt-2 truncate font-mono text-[11px] font-semibold text-muted">
            {{ item.methodOrTech }}
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
