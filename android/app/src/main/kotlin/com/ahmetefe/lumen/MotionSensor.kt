package com.ahmetefe.lumen

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.HandlerThread

/**
 * How the phone is turned, for looking around in Efai's SPACE (web/js/efmotion.js).
 *
 * The source is TYPE_GAME_ROTATION_VECTOR: gyroscope and gravity without the compass, so nothing jumps next to metal. The page asks for
 * the newest attitude once a frame with [read]; nothing is pushed to it, stored or sent. The sensor runs only while the page wants it
 * AND the activity is in front.
 */
class MotionSensor(private val context: Context) : SensorEventListener {
    private val manager get() = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    private val sensor get() = manager?.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    private var wanted = false; private var front = true; private var thread: HandlerThread? = null
    @Volatile private var last = ""

    /** whether this phone can do it at all */
    fun has(): Boolean = sensor != null

    /** @return false when the phone has no such sensor */
    @Synchronized fun start(): Boolean { wanted = has(); apply(); return wanted }
    @Synchronized fun stop() { wanted = false; apply() }
    /** the activity goes to the back or comes to the front; what the page wanted stays as it is */
    @Synchronized fun front(on: Boolean) { front = on; apply() }
    /** newest attitude as "x,y,z,w"; empty before the first reading and while the sensor rests */
    fun read(): String = last

    private fun apply() {
        val run = wanted && front; if (run == (thread != null)) return
        if (run) {
            val t = HandlerThread("efai-motion").apply { start() }
            if (manager?.registerListener(this, sensor, RATE_US, Handler(t.looper)) == true) thread = t else { t.quitSafely(); wanted = false }
        } else { manager?.unregisterListener(this); thread?.quitSafely(); thread = null; last = "" }
    }

    override fun onSensorChanged(e: SensorEvent) { last = pack(e.values) }
    override fun onAccuracyChanged(s: Sensor?, accuracy: Int) = Unit

    companion object {
        /** 100 readings a second: enough for a 120 Hz screen after smoothing, and below the limit that needs a permission */
        const val RATE_US = 10_000
        /** the four numbers of a rotation vector as text; the fourth is worked out where a phone leaves it away */
        fun pack(v: FloatArray): String {
            if (v.size < 3 || v.any { !it.isFinite() }) return ""
            val w = if (v.size > 3) v[3] else kotlin.math.sqrt((1f - v[0] * v[0] - v[1] * v[1] - v[2] * v[2]).coerceAtLeast(0f))
            return "${v[0]},${v[1]},${v[2]},$w"
        }
    }
}
