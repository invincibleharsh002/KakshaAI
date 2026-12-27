import jsQR from 'jsqr'
import * as pdfjsLib from 'pdfjs-dist'
import {
  adaptiveThreshold,
  computeHomography,
  detectCornerFiducials,
  evaluateWarpedOmrGray,
  gaussianBlur3x3,
  rgbaToGrayscale,
  warpPerspectiveGray,
} from '../../../../shared/omrReaderCore.js'

// Configure pdf.js worker cleanly for Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf'])
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

export function validateOmrUploadFile(file) {
  if (!file) return 'No file provided.'
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return `Unsupported file type "${file.type}". Upload JPG, PNG, or PDF.`
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File "${file.name}" exceeds 20 MB limit.`
  }
  return null
}

/**
 * Loads OpenCV.js dynamically if not already present (non-blocking; falls back to
 * shared deterministic pure-JS homography/thresholding if offline).
 */
export function loadOpenCvScript() {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.cv?.Mat) return Promise.resolve(true)

  return new Promise((resolve) => {
    const existing = document.getElementById('opencv-js-cdn')
    if (existing) {
      resolve(Boolean(window.cv?.Mat))
      return
    }
    const script = document.createElement('script')
    script.id = 'opencv-js-cdn'
    script.src = 'https://docs.opencv.org/4.x/opencv.js'
    script.async = true
    script.onload = () => {
      if (window.cv) {
        window.cv.onRuntimeInitialized = () => resolve(true)
        setTimeout(() => resolve(Boolean(window.cv?.Mat)), 2500)
      } else {
        resolve(false)
      }
    }
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })
}

async function fileToImageDataList(file) {
  if (file.type === 'application/pdf') {
    const arrayBuffer = await file.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    const pages = []
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
      const page = await pdf.getPage(pageNo)
      const viewport = page.getViewport({ scale: 1.8 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      const ctx = canvas.getContext('2d')
      await page.render({ canvasContext: ctx, viewport }).promise
      pages.push({
        label: `${file.name} (Page ${pageNo})`,
        imageData: ctx.getImageData(0, 0, canvas.width, canvas.height),
      })
    }
    return pages
  }

  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const maxDim = 1600
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return [{ label: file.name, imageData: ctx.getImageData(0, 0, canvas.width, canvas.height) }]
}

function grayscaleToDataUrl(gray, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const imgData = ctx.createImageData(width, height)
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    const v = gray[i]
    imgData.data[p] = v
    imgData.data[p + 1] = v
    imgData.data[p + 2] = v
    imgData.data[p + 3] = 255
  }
  ctx.putImageData(imgData, 0, 0)
  return canvas.toDataURL('image/jpeg', 0.82)
}

function tryWarpWithOpenCv(imageData, dstW, dstH, srcPts, dstPts) {
  if (!window.cv?.Mat) return null
  const cv = window.cv
  const srcMat = cv.matFromImageData(imageData)
  const grayMat = new cv.Mat()
  const blurMat = new cv.Mat()
  const warpedMat = new cv.Mat()
  const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, srcPts.flat())
  const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, dstPts.flat())
  let M = null

  try {
    cv.cvtColor(srcMat, grayMat, cv.COLOR_RGBA2GRAY)
    cv.GaussianBlur(grayMat, blurMat, new cv.Size(3, 3), 0)
    M = cv.getPerspectiveTransform(srcTri, dstTri)
    cv.warpPerspective(blurMat, warpedMat, M, new cv.Size(dstW, dstH))
    return new Uint8Array(warpedMat.data)
  } catch {
    return null
  } finally {
    srcMat.delete()
    grayMat.delete()
    blurMat.delete()
    warpedMat.delete()
    srcTri.delete()
    dstTri.delete()
    if (M) M.delete()
  }
}

function decodeQrFromWarpedGray(warpedGray, dstW, dstH, qrRegion, pxPerMm) {
  const pad = 4
  const x0 = Math.max(0, Math.floor((qrRegion.x - pad) * pxPerMm))
  const y0 = Math.max(0, Math.floor((qrRegion.y - pad) * pxPerMm))
  const w = Math.min(dstW - x0, Math.ceil((qrRegion.width + pad * 2) * pxPerMm))
  const h = Math.min(dstH - y0, Math.ceil((qrRegion.height + pad * 2) * pxPerMm))
  const rgba = new Uint8ClampedArray(w * h * 4)

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = warpedGray[(y0 + y) * dstW + (x0 + x)]
      const idx = (y * w + x) * 4
      rgba[idx] = v
      rgba[idx + 1] = v
      rgba[idx + 2] = v
      rgba[idx + 3] = 255
    }
  }

  const qrResult = jsQR(rgba, w, h)
  if (!qrResult?.data) return null
  try {
    return JSON.parse(qrResult.data)
  } catch {
    return { raw: qrResult.data }
  }
}

/**
 * Scans an uploaded image or PDF batch entirely in the browser (student images stay local).
 */
export async function scanOmrFilesInBrowser(files, expectedAssessmentId, layout, loadConfigById) {
  const results = []
  const pxPerMm = 5

  for (const file of files) {
    const err = validateOmrUploadFile(file)
    if (err) {
      results.push({ label: file?.name || 'file', ok: false, error: err, flags: ['invalid_upload'], answers: [] })
      continue
    }

    const pages = await fileToImageDataList(file)
    for (const page of pages) {
      const { imageData, label } = page
      const gray = rgbaToGrayscale(imageData.data, imageData.width, imageData.height)
      const blurred = gaussianBlur3x3(gray, imageData.width, imageData.height)
      const bin = adaptiveThreshold(
        blurred,
        imageData.width,
        imageData.height,
        Math.max(15, Math.round(Math.min(imageData.width, imageData.height) * 0.024)),
        14,
      )
      const fiducials = detectCornerFiducials(bin, imageData.width, imageData.height)

      if (!fiducials) {
        results.push({
          label,
          ok: false,
          error: 'Could not detect all 4 corner fiducial squares. Retake photo in even lighting.',
          flags: ['fiducials_not_found'],
          answers: [],
        })
        continue
      }

      const activeLayout = layout
      const dstW = Math.round(activeLayout.page.widthMm * pxPerMm)
      const dstH = Math.round(activeLayout.page.heightMm * pxPerMm)
      const dstPts = [
        [activeLayout.fiducials.topLeft.cx * pxPerMm, activeLayout.fiducials.topLeft.cy * pxPerMm],
        [activeLayout.fiducials.topRight.cx * pxPerMm, activeLayout.fiducials.topRight.cy * pxPerMm],
        [activeLayout.fiducials.bottomRight.cx * pxPerMm, activeLayout.fiducials.bottomRight.cy * pxPerMm],
        [activeLayout.fiducials.bottomLeft.cx * pxPerMm, activeLayout.fiducials.bottomLeft.cy * pxPerMm],
      ]
      const srcPts = [
        [fiducials.topLeft.cx, fiducials.topLeft.cy],
        [fiducials.topRight.cx, fiducials.topRight.cy],
        [fiducials.bottomRight.cx, fiducials.bottomRight.cy],
        [fiducials.bottomLeft.cx, fiducials.bottomLeft.cy],
      ]

      const cvWarped = tryWarpWithOpenCv(imageData, dstW, dstH, srcPts, dstPts)
      const engine = cvWarped ? 'opencv.js' : 'js-homography'
      const warpedGray =
        cvWarped ||
        warpPerspectiveGray(
          gray,
          imageData.width,
          imageData.height,
          dstW,
          dstH,
          computeHomography(dstPts, srcPts),
        )

      const qrData = decodeQrFromWarpedGray(warpedGray, dstW, dstH, activeLayout.qrRegion, pxPerMm)
      let evalLayout = activeLayout
      const extraFlags = []

      if (qrData?.assessmentId && expectedAssessmentId && qrData.assessmentId !== expectedAssessmentId) {
        extraFlags.push(`wrong sheet/assessment (QR=${qrData.assessmentId})`)
      } else if (qrData?.assessmentId && !expectedAssessmentId && loadConfigById) {
        try {
          const loaded = await loadConfigById(qrData.assessmentId)
          if (loaded?.layout) evalLayout = loaded.layout
        } catch {
          extraFlags.push('qr_assessment_load_failed')
        }
      }

      const decoded = evaluateWarpedOmrGray(warpedGray, dstW, dstH, evalLayout)
      const finalSetCode = decoded.setCode || qrData?.setCode || 'A'
      if (decoded.setCode && qrData?.setCode && decoded.setCode !== qrData.setCode) {
        extraFlags.push(`set mismatch (bubble=${decoded.setCode}, QR=${qrData.setCode})`)
      }

      const previewDataUrl = grayscaleToDataUrl(warpedGray, dstW, dstH)

      results.push({
        label,
        ok: true,
        engine,
        qrData,
        layout: evalLayout,
        warpedWidth: dstW,
        warpedHeight: dstH,
        previewDataUrl,
        rollNumber: decoded.rollNumber,
        setCode: finalSetCode,
        answers: decoded.answers,
        flags: [...extraFlags, ...decoded.flags],
      })
    }
  }

  return results
}
