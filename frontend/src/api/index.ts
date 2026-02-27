import axios from 'axios'
import type { AugmentationType, InpaintBackend, SAMClickPoint } from '../types'

const http = axios.create({ baseURL: '/api' })

/** 上传图片，返回服务端图片 id */
export async function uploadImage(file: File): Promise<{ image_id: string }> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await http.post('/images/upload', form)
  return data
}

/**
 * SAM 点击分割 — 最核心的交互
 * 传入图片 id、前/背景点，返回精确 mask (base64 PNG)
 */
export async function samSegment(params: {
  image_id: string
  points: SAMClickPoint[]
}): Promise<{ mask_b64: string; bbox: [number, number, number, number] }> {
  const { data } = await http.post('/sam/segment', params)
  return data
}

/**
 * 图像增强主接口
 * - opencv: 即时，不需要 GPU
 * - lama:  轻量级深度模型，CPU/GPU 皆可
 * - sd:    Stable Diffusion Inpainting + ControlNet
 */
export async function augmentRegion(params: {
  image_id: string
  mask_b64: string          // 黑白 mask，白色=需要重绘区域
  aug_type: AugmentationType
  backend: InpaintBackend
  prompt?: string           // 仅 sd 模式使用
}): Promise<{ result_b64: string; job_id: string }> {
  const { data } = await http.post('/augment/run', params)
  return data
}

/** 批量导出增强后数据集 */
export async function exportDataset(params: {
  image_ids: string[]
  format: 'yolo' | 'coco' | 'voc'
  include_original: boolean
}): Promise<{ download_url: string }> {
  const { data } = await http.post('/export/dataset', params)
  return data
}

/** 获取后端模型状态（是否已加载 SAM / LaMa / SD） */
export async function getModelStatus(): Promise<{
  sam: boolean
  lama: boolean
  sd: boolean
}> {
  const { data } = await http.get('/models/status')
  return data
}
