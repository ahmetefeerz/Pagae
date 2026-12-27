package com.ahmetefe.lumen

import org.junit.Assert.assertEquals
import org.junit.Test

class MotionSensorTest {
    private fun read(s: String) = s.split(',').map { it.toFloat() }

    @Test fun fourNumbersAreHandedOverAsTheyAre() = assertEquals(listOf(0.1f, -0.2f, 0.3f, 0.9f), read(MotionSensor.pack(floatArrayOf(0.1f, -0.2f, 0.3f, 0.9f, 0f))))

    @Test fun aMissingFourthNumberIsWorkedOut() = assertEquals(0.8f, read(MotionSensor.pack(floatArrayOf(0.6f, 0f, 0f)))[3], 1e-6f)

    @Test fun aRoundingErrorNeverGivesNotANumber() = assertEquals(0f, read(MotionSensor.pack(floatArrayOf(1.0001f, 0f, 0f)))[3], 0f)

    @Test fun brokenReadingsAreDropped() { assertEquals("", MotionSensor.pack(floatArrayOf(Float.NaN, 0f, 0f, 1f))); assertEquals("", MotionSensor.pack(floatArrayOf(0f, 1f))) }
}
