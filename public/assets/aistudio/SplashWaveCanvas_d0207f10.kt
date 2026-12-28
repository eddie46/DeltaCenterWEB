package com.rphone.v3.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import kotlinx.coroutines.isActive
import kotlin.math.hypot
import kotlin.random.Random

/**
 * Port dari `SplashWaveView.kt` (Android custom View) ke Compose Canvas.
 * Visual & logic generator jalur dipertahankan sama persis (Manhattan-routing
 * PCB trace + pad/via di belokan + footprint di ujung + data pulse dengan
 * ekor komet, gradient cyan → ungu → magenta). Yang berubah cuma mekanisme
 * animasi (ValueAnimator Android → LaunchedEffect + withFrameNanos di
 * Compose) dan API drawing (android.graphics.Canvas/Paint → DrawScope).
 */

private val cyan = Color(0xFF22D3EE)
private val purple = Color(0xFF8B5CF6)
private val magenta = Color(0xFFD946EF)

private class TracePath(
    val xs: FloatArray,
    val ys: FloatArray,
    val segLen: FloatArray,
    val totalLen: Float,
    val speedPxPerSec: Float,
    val colorFrac: Float,
    val pulseCount: Int
)

private fun generateTraces(w: Float, h: Float, density: Float, traceCount: Int = 12): List<TracePath> {
    val rnd = Random(System.nanoTime())
    val grid = 34f * density
    val traces = mutableListOf<TracePath>()
    repeat(traceCount) {
        var x = (rnd.nextInt((w / grid).toInt().coerceAtLeast(1))) * grid
        var y = (rnd.nextInt((h / grid).toInt().coerceAtLeast(1))) * grid
        val xs = mutableListOf(x)
        val ys = mutableListOf(y)
        var lastDir = -1
        val steps = 3 + rnd.nextInt(4)
        repeat(steps) {
            var dir = rnd.nextInt(4) // 0=kanan 1=kiri 2=bawah 3=atas
            val isReverse = lastDir != -1 && (dir xor lastDir) == 1 && (minOf(dir, lastDir) % 2 == 0)
            if (isReverse) dir = (dir + 1) % 4
            val hop = (1 + rnd.nextInt(3)) * grid
            when (dir) {
                0 -> x = (x + hop).coerceAtMost(w)
                1 -> x = (x - hop).coerceAtLeast(0f)
                2 -> y = (y + hop).coerceAtMost(h)
                else -> y = (y - hop).coerceAtLeast(0f)
            }
            xs.add(x); ys.add(y)
            lastDir = dir
        }
        val segLen = FloatArray(xs.size - 1)
        var total = 0f
        for (i in 0 until xs.size - 1) {
            val l = hypot((xs[i + 1] - xs[i]).toDouble(), (ys[i + 1] - ys[i]).toDouble()).toFloat()
            segLen[i] = l
            total += l
        }
        traces.add(
            TracePath(
                xs = xs.toFloatArray(),
                ys = ys.toFloatArray(),
                segLen = segLen,
                totalLen = total.coerceAtLeast(1f),
                speedPxPerSec = (36f + rnd.nextFloat() * 40f) * density,
                colorFrac = rnd.nextFloat(),
                pulseCount = 1 + rnd.nextInt(2)
            )
        )
    }
    return traces
}

private fun colorAt(fraction: Float): Color {
    val f = fraction.coerceIn(0f, 1f)
    return if (f < 0.5f) lerpColor(cyan, purple, f / 0.5f) else lerpColor(purple, magenta, (f - 0.5f) / 0.5f)
}

private fun lerpColor(a: Color, b: Color, t: Float): Color {
    val tt = t.coerceIn(0f, 1f)
    return Color(
        red = a.red + (b.red - a.red) * tt,
        green = a.green + (b.green - a.green) * tt,
        blue = a.blue + (b.blue - a.blue) * tt,
        alpha = 1f
    )
}

/** Titik (x,y) pada jarak [dist] di sepanjang jalur, wrap otomatis. */
private fun pointAt(path: TracePath, dist: Float): Offset {
    var d = dist % path.totalLen
    if (d < 0f) d += path.totalLen
    var acc = 0f
    for (i in path.segLen.indices) {
        val segLen = path.segLen[i]
        if (d <= acc + segLen || i == path.segLen.size - 1) {
            val t = if (segLen > 0f) ((d - acc) / segLen).coerceIn(0f, 1f) else 0f
            val x = path.xs[i] + (path.xs[i + 1] - path.xs[i]) * t
            val y = path.ys[i] + (path.ys[i + 1] - path.ys[i]) * t
            return Offset(x, y)
        }
        acc += segLen
    }
    return Offset(path.xs.last(), path.ys.last())
}

@Composable
fun SplashWaveCanvas(modifier: Modifier = Modifier, density: Float = 1f) {
    var time by remember { mutableStateOf(0f) }
    var traces by remember { mutableStateOf<List<TracePath>>(emptyList()) }
    var lastSize by remember { mutableStateOf(Offset.Zero) }

    androidx.compose.runtime.LaunchedEffect(Unit) {
        var lastNanos = System.nanoTime()
        while (isActive) {
            kotlinx.coroutines.delay(33L) // ~30fps agar ringan di mode rekam OBS
            val now = System.nanoTime()
            time += (now - lastNanos) / 1_000_000_000f
            lastNanos = now
        }
    }

    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return@Canvas
        if (traces.isEmpty() || lastSize.x != w || lastSize.y != h) {
            traces = generateTraces(w, h, density)
            lastSize = Offset(w, h)
        }
        val dp = density

        // 1) Jalur PCB statis, dim
        traces.forEach { path ->
            for (i in 0 until path.xs.size - 1) {
                drawLine(
                    color = cyan.copy(alpha = 0x30 / 255f),
                    start = Offset(path.xs[i], path.ys[i]),
                    end = Offset(path.xs[i + 1], path.ys[i + 1]),
                    strokeWidth = 1.3f * dp,
                    cap = StrokeCap.Round
                )
            }
        }

        // 2) Pad/via di tiap belokan + footprint di ujung jalur
        traces.forEach { path ->
            for (i in path.xs.indices) {
                val isEnd = i == 0 || i == path.xs.size - 1
                val x = path.xs[i]; val y = path.ys[i]
                if (isEnd) {
                    val s = 5f * dp
                    drawRect(
                        color = cyan.copy(alpha = 0x55 / 255f),
                        topLeft = Offset(x - s, y - s),
                        size = androidx.compose.ui.geometry.Size(s * 2, s * 2),
                        style = Stroke(width = 1.1f * dp)
                    )
                    drawCircle(cyan.copy(alpha = 0x40 / 255f), radius = 2f * dp, center = Offset(x, y))
                } else {
                    drawCircle(
                        cyan.copy(alpha = 0x38 / 255f),
                        radius = 3f * dp,
                        center = Offset(x, y),
                        style = Stroke(width = 1f * dp)
                    )
                    drawCircle(cyan.copy(alpha = 0x22 / 255f), radius = 1.3f * dp, center = Offset(x, y))
                }
            }
        }

        // 3) Data pulse mengalir sepanjang jalur, dgn ekor komet
        traces.forEach { path ->
            val col = colorAt(path.colorFrac)
            val spacing = path.totalLen / path.pulseCount
            for (k in 0 until path.pulseCount) {
                val headDist = time * path.speedPxPerSec + k * spacing
                for (tail in 4 downTo 0) {
                    val tailDist = headDist - tail * (6f * dp)
                    val p = pointAt(path, tailDist)
                    val tailAlpha = if (tail == 0) 235 else (180 - tail * 40).coerceAtLeast(0)
                    val radius = if (tail == 0) 2.4f * dp else (2.4f - tail * 0.35f).coerceAtLeast(0.6f) * dp
                    if (tail == 0) {
                        drawCircle(col.copy(alpha = 70 / 255f), radius = radius * 3f, center = p)
                    }
                    drawCircle(col.copy(alpha = tailAlpha / 255f), radius = radius, center = p)
                }
            }
        }
    }
}

/**
 * withFrameNanos ada di androidx.compose.ui.frameClock lewat MonotonicFrameClock;
 * wrapper kecil ini menghindari import ambigu antar-package Compose Desktop.
 */
private suspend inline fun withFrameNanosCompat(crossinline onFrame: (Long) -> Unit) {
    androidx.compose.runtime.withFrameNanos { nanos -> onFrame(nanos) }
}
