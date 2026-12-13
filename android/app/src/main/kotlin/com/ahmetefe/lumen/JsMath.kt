package com.ahmetefe.lumen

/** JavaScript's arithmetic where Java's differs, so ported code lands on the web app's very numbers */
object JsMath {
    /** V8's Math.hypot (scaled by the largest value, Kahan-summed) */
    fun hypot(vararg v: Double): Double {
        var max = 0.0; var nan = false; for (x in v) { if (x.isNaN()) nan = true else max = maxOf(max, Math.abs(x)) }
        if (max == Double.POSITIVE_INFINITY) return max; if (nan) return Double.NaN; if (max == 0.0) return 0.0
        var sum = 0.0; var comp = 0.0; for (x in v) { val n = Math.abs(x) / max; val summand = n * n - comp; val pre = sum + summand; comp = (pre - sum) - summand; sum = pre }
        return Math.sqrt(sum) * max
    }
    /** Math.round(x * 10) / 10 written as JavaScript prints it ("12.3", "-5", "0") */
    fun tenth(x: Double): String { val v = Math.round(x * 10); if (v == 0L) return "0"; val a = Math.abs(v); val s = (if (v < 0) "-" else "") + (a / 10); return if (a % 10 == 0L) s else "$s.${a % 10}" }
}
