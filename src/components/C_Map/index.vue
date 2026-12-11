<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-12-02
 * @Description: 地图组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-map"
    :style="componentTheme"
    role="region"
    :aria-label="ariaLabel"
    :aria-busy="loading"
  >
    <div
      ref="mapContainer"
      class="map-container"
      :style="{ height: height }"
    ></div>
    <div
      v-if="loading"
      class="map-loading"
      role="status"
      aria-live="polite"
      aria-label="地图加载中"
    >
      <LoadingGlyph :size="34" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import LoadingGlyph from '../C_Loading/index.vue'

  import type {
    LatLngTuple,
    LeafletMouseEvent,
    Map as LeafletMap,
    Marker as LeafletMarker,
  } from 'leaflet'
  import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'

  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { DEFAULT_MAP_CONFIG } from './data'
  import { loadAMapApi } from './amapLoader'
  import { loadLeafletApi } from './leafletLoader'
  import {
    getValidMapMarkers,
    isValidMapCoordinate,
    normalizeMapZoom,
    resolveTileConfig,
    toAMapPosition,
  } from './mapUtils'
  import type {
    AMapApi,
    AMapInfoWindowInstance,
    AMapMapInstance,
    AMapMarkerInstance,
    MapCoordinate,
    MapExpose,
    MapFitOptions,
    MapInstance,
    MapMarker,
    MapMarkerEvent,
    MapProps,
  } from './types'

  defineOptions({ name: 'C_Map' })

  const props = withDefaults(defineProps<MapProps>(), {
    height: DEFAULT_MAP_CONFIG.height,
    center: () => [...DEFAULT_MAP_CONFIG.center] as MapCoordinate,
    zoom: DEFAULT_MAP_CONFIG.zoom,
    markers: () => [],
    mapType: DEFAULT_MAP_CONFIG.mapType,
    amapKey: '',
    amapLoadTimeout: 15_000,
    amapOptions: () => ({}),
    tileConfig: () => ({}),
    zoomControl: true,
    preferCanvas: true,
    fitMarkersOnInit: false,
    ariaLabel: '地图',
  })

  const emit = defineEmits<{
    ready: [map: MapInstance]
    markerClick: [marker: MapMarker, event: MapMarkerEvent]
    error: [error: Error]
  }>()

  const mapContainer = ref<HTMLElement>()
  const componentTheme = useComponentTheme()
  let resizeObserver: ResizeObserver | undefined
  let previousSize = ''
  const loading = ref(true)
  let leafletApi: typeof import('leaflet') | null = null
  let leafletMap: LeafletMap | null = null
  let leafletMarkers: LeafletMarker[] = []
  let amapApi: AMapApi | null = null
  let amapMap: AMapMapInstance | null = null
  let amapMarkers: AMapMarkerInstance[] = []
  let amapInfoWindows: AMapInfoWindowInstance[] = []
  let initVersion = 0
  let disposed = false

  const toError = (error: unknown): Error =>
    error instanceof Error ? error : new Error(String(error))

  const clearLeafletMarkers = (): void => {
    leafletMarkers.forEach(marker => marker.remove())
    leafletMarkers = []
  }

  const clearAMapMarkers = (): void => {
    amapInfoWindows.forEach(infoWindow => infoWindow.close?.())
    amapInfoWindows = []
    amapMarkers.forEach(marker => marker.setMap?.(null))
    amapMarkers = []
  }

  const resetMapInstances = (): void => {
    clearLeafletMarkers()
    clearAMapMarkers()
    const currentLeafletMap = leafletMap
    leafletMap = null
    // Leaflet 1.9 的缩放兜底定时器不会随 remove() 取消。先终止其内部
    // transition 状态，确保容器销毁后的迟到回调直接返回。
    if (currentLeafletMap) {
      const animatedMap = currentLeafletMap as LeafletMap & {
        _animatingZoom?: boolean
      }
      animatedMap._animatingZoom = false
    }
    currentLeafletMap?.stop()
    currentLeafletMap?.remove()
    amapMap?.destroy()
    amapMap = null
    mapContainer.value?.replaceChildren()
  }

  const beginInitialization = (): number => {
    const version = ++initVersion
    resetMapInstances()
    loading.value = true
    return version
  }

  const isCurrentInitialization = (version: number): boolean =>
    !disposed && version === initVersion

  const requireValidCenter = (): MapCoordinate => {
    if (isValidMapCoordinate(props.center)) return props.center
    throw new Error('地图中心坐标无效，应使用 [纬度, 经度] 且处于合法范围')
  }

  const finishInitializationError = (version: number, error: unknown): void => {
    if (!isCurrentInitialization(version)) return
    resetMapInstances()
    loading.value = false
    emit('error', toError(error))
  }

  const addLeafletMarkers = (): void => {
    const L = leafletApi
    const targetMap = leafletMap
    if (!targetMap || !L || props.mapType !== 'osm') return
    clearLeafletMarkers()
    // 不依赖 Leaflet 根据 CSS 文件名猜测图片路径；打包器会重命名资源。
    const icon = L.icon({
      iconUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40"><path d="M14 39S1 24 1 14a13 13 0 0 1 26 0c0 10-13 25-13 25Z" fill="#287be8" stroke="white" stroke-width="2"/><circle cx="14" cy="14" r="5" fill="white"/></svg>')}`,
      iconSize: [28, 40],
      iconAnchor: [14, 40],
      popupAnchor: [0, -35],
    })
    getValidMapMarkers(props.markers).forEach(marker => {
      const leafletMarker = L.marker([marker.lat, marker.lng], {
        icon,
        title: marker.title || marker.popup || '',
      })
      if (marker.popup) {
        const popup = document.createElement('span')
        popup.textContent = marker.popup
        leafletMarker.bindPopup(popup)
      }
      leafletMarker.on('click', (event: LeafletMouseEvent) => {
        emit('markerClick', marker, event)
      })
      leafletMarker.addTo(targetMap)
      leafletMarkers.push(leafletMarker)
    })
  }

  const addAMapMarkers = (): void => {
    const AMap = amapApi
    const targetMap = amapMap
    if (!targetMap || !AMap || props.mapType !== 'amap') return
    clearAMapMarkers()
    getValidMapMarkers(props.markers).forEach(marker => {
      const amapMarker = new AMap.Marker({
        position: toAMapPosition([marker.lat, marker.lng]),
        title: marker.title || marker.popup || '',
      })
      if (marker.popup) {
        const content = document.createElement('span')
        content.textContent = marker.popup
        const infoWindow = new AMap.InfoWindow({
          content,
          offset: new AMap.Pixel(0, -30),
        })
        amapInfoWindows.push(infoWindow)
        amapMarker.on('click', event => {
          infoWindow.open(targetMap, amapMarker.getPosition())
          emit('markerClick', marker, event)
        })
      } else {
        amapMarker.on('click', event => emit('markerClick', marker, event))
      }
      amapMarker.setMap(targetMap)
      amapMarkers.push(amapMarker)
    })
  }

  const getMap = (): MapInstance | null => leafletMap || amapMap

  const refresh = (): void => {
    leafletMap?.invalidateSize({ pan: false })
    amapMap?.resize?.()
  }

  const fitToMarkers = (options: MapFitOptions = {}): boolean => {
    const validMarkers = getValidMapMarkers(props.markers)
    if (validMarkers.length === 0) return false

    if (leafletMap) {
      const coordinates: LatLngTuple[] = validMarkers.map(marker => [
        marker.lat,
        marker.lng,
      ])
      leafletMap.fitBounds(coordinates, {
        maxZoom: options.maxZoom,
        padding: options.padding,
      })
      return true
    }

    if (amapMap && amapMarkers.length > 0) {
      const [horizontal = 0, vertical = 0] = options.padding || []
      amapMap.setFitView?.(
        amapMarkers,
        false,
        [vertical, horizontal, vertical, horizontal],
        options.maxZoom
      )
      return true
    }
    return false
  }

  const initOSMMap = async (): Promise<void> => {
    if (!mapContainer.value) return
    const version = beginInitialization()
    try {
      const L = await loadLeafletApi()
      if (!isCurrentInitialization(version) || !mapContainer.value) return
      leafletApi = L
      const { url, options } = resolveTileConfig(props.tileConfig)
      const zoom = normalizeMapZoom(
        props.zoom,
        options.minZoom,
        options.maxZoom
      )
      leafletMap = L.map(mapContainer.value, {
        center: requireValidCenter(),
        zoom,
        zoomControl: props.zoomControl,
        preferCanvas: props.preferCanvas,
      })
      L.tileLayer(url, options).addTo(leafletMap)
      addLeafletMarkers()
      if (props.fitMarkersOnInit) fitToMarkers()
      await nextTick()
      requestAnimationFrame(() => {
        if (isCurrentInitialization(version)) refresh()
      })
      if (!isCurrentInitialization(version) || !leafletMap) return
      loading.value = false
      emit('ready', leafletMap)
    } catch (error) {
      finishInitializationError(version, error)
    }
  }

  const initAMap = async (): Promise<void> => {
    if (!mapContainer.value) return
    const version = beginInitialization()
    try {
      const AMap = await loadAMapApi(
        props.amapKey,
        props.amapLoadTimeout,
        props.amapSecurityConfig
      )
      if (!isCurrentInitialization(version) || !mapContainer.value) return
      amapApi = AMap
      amapMap = new AMap.Map(mapContainer.value, {
        ...props.amapOptions,
        zoom: normalizeMapZoom(props.zoom, 1, 20),
        center: toAMapPosition(requireValidCenter()),
      })
      addAMapMarkers()
      if (props.fitMarkersOnInit) fitToMarkers()
      loading.value = false
      emit('ready', amapMap)
    } catch (error) {
      finishInitializationError(version, error)
    }
  }

  const initializeMap = async (): Promise<void> => {
    if (props.mapType === 'amap') await initAMap()
    else await initOSMMap()
  }

  watch(
    () => props.markers,
    () => {
      if (props.mapType === 'osm') addLeafletMarkers()
      else addAMapMarkers()
    },
    { deep: true }
  )

  watch(
    [
      () => props.mapType,
      () => props.amapKey,
      () => props.amapSecurityConfig,
      () => props.amapLoadTimeout,
      () => props.amapOptions,
      () => props.tileConfig,
      () => props.zoomControl,
      () => props.preferCanvas,
    ],
    () => void initializeMap(),
    { deep: true }
  )

  watch(
    [() => props.center, () => props.zoom],
    () => {
      if (!isValidMapCoordinate(props.center)) {
        emit('error', new Error('地图中心坐标无效，应使用 [纬度, 经度]'))
        return
      }
      leafletMap?.setView(props.center, normalizeMapZoom(props.zoom))
      amapMap?.setCenter(toAMapPosition(props.center))
      amapMap?.setZoom(normalizeMapZoom(props.zoom, 1, 20))
    },
    { deep: true }
  )

  onMounted(async () => {
    await nextTick()
    if (disposed) return
    if (typeof ResizeObserver !== 'undefined' && mapContainer.value) {
      resizeObserver = new ResizeObserver(entries => {
        const { width, height } = entries[0]?.contentRect ?? {
          width: 0,
          height: 0,
        }
        const size = `${width}:${height}`
        if (size === previousSize) return
        previousSize = size
        // 隐藏状态只记录尺寸；再次显示时刷新，不调用零尺寸 SDK 布局。
        if (width > 0 && height > 0 && !disposed) refresh()
      })
      resizeObserver.observe(mapContainer.value)
    }
    await initializeMap()
  })

  onUnmounted(() => {
    disposed = true
    initVersion += 1
    resizeObserver?.disconnect()
    resetMapInstances()
  })

  defineExpose<MapExpose>({ fitToMarkers, getMap, refresh })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
