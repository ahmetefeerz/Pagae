package com.ahmetefe.lumen.book

import android.graphics.Bitmap
import android.opengl.GLES30
import android.opengl.GLUtils
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Small OpenGL ES 3.0 helpers for the book renderer. All of it must run on the GL thread. */
class GlProgram(vertex: String, fragment: String, attribs: List<String>, private val name: String) {
    private class U(val loc: Int, val type: Int)
    private val id: Int
    private val uniforms = HashMap<String, U>()

    init {
        fun compile(type: Int, src: String): Int {
            val s = GLES30.glCreateShader(type); GLES30.glShaderSource(s, src); GLES30.glCompileShader(s)
            val ok = IntArray(1); GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) { val log = GLES30.glGetShaderInfoLog(s); GLES30.glDeleteShader(s); throw IllegalStateException("$name shader: $log") }
            return s
        }
        id = GLES30.glCreateProgram()
        val vs = compile(GLES30.GL_VERTEX_SHADER, vertex); val fs = compile(GLES30.GL_FRAGMENT_SHADER, fragment)
        GLES30.glAttachShader(id, vs); GLES30.glAttachShader(id, fs)
        attribs.forEachIndexed { i, a -> GLES30.glBindAttribLocation(id, i, a) }
        GLES30.glLinkProgram(id)
        val ok = IntArray(1); GLES30.glGetProgramiv(id, GLES30.GL_LINK_STATUS, ok, 0)
        if (ok[0] == 0) throw IllegalStateException("$name link: " + GLES30.glGetProgramInfoLog(id))
        GLES30.glDeleteShader(vs); GLES30.glDeleteShader(fs)
        val n = IntArray(1); GLES30.glGetProgramiv(id, GLES30.GL_ACTIVE_UNIFORMS, n, 0)
        val size = IntArray(1); val type = IntArray(1)
        for (i in 0 until n[0]) { val nm = GLES30.glGetActiveUniform(id, i, size, 0, type, 0); uniforms[nm.removeSuffix("[0]")] = U(GLES30.glGetUniformLocation(id, nm), type[0]) }
    }
    fun use(): GlProgram { GLES30.glUseProgram(id); return this }
    /** unknown names are ignored, like in the web engine: one draw routine serves shaders of different levels */
    fun set(name: String, v: Double) { val u = uniforms[name] ?: return; when (u.type) { GLES30.GL_FLOAT -> GLES30.glUniform1f(u.loc, v.toFloat()); GLES30.GL_INT, GLES30.GL_SAMPLER_2D, GLES30.GL_BOOL -> GLES30.glUniform1i(u.loc, v.toInt()) } }
    fun set(name: String, v: Int) = set(name, v.toDouble())
    fun set(name: String, a: Double, b: Double) { val u = uniforms[name] ?: return; GLES30.glUniform2f(u.loc, a.toFloat(), b.toFloat()) }
    fun set(name: String, v: DoubleArray) { val u = uniforms[name] ?: return; if (v.size >= 4 && u.type == GLES30.GL_FLOAT_VEC4) GLES30.glUniform4f(u.loc, v[0].toFloat(), v[1].toFloat(), v[2].toFloat(), v[3].toFloat()) else if (v.size >= 3) GLES30.glUniform3f(u.loc, v[0].toFloat(), v[1].toFloat(), v[2].toFloat()) else GLES30.glUniform2f(u.loc, v[0].toFloat(), v[1].toFloat()) }
    fun vec2s(name: String, v: FloatArray) { val u = uniforms[name] ?: return; GLES30.glUniform2fv(u.loc, v.size / 2, v, 0) }
    fun vec3s(name: String, v: FloatArray) { val u = uniforms[name] ?: return; GLES30.glUniform3fv(u.loc, v.size / 3, v, 0) }
    fun mvp(m: DoubleArray) { val u = uniforms["u_mvp"] ?: return; GLES30.glUniformMatrix4fv(u.loc, 1, false, Mat4.gl(m), 0) }
    fun mat(name: String, m: DoubleArray) { val u = uniforms[name] ?: return; GLES30.glUniformMatrix4fv(u.loc, 1, false, Mat4.gl(m), 0) }
    fun release() { GLES30.glDeleteProgram(id) }
}

private fun floats(a: FloatArray) = ByteBuffer.allocateDirect(a.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(a); position(0) }
private fun ints(a: IntArray) = ByteBuffer.allocateDirect(a.size * 4).order(ByteOrder.nativeOrder()).asIntBuffer().apply { put(a); position(0) }

/** an indexed mesh: [stride] bytes per vertex, attributes given as (components, byte offset) */
open class GlMesh(vertices: FloatArray, indices: IntArray, stride: Int, attribs: List<Pair<Int, Int>>) {
    private val vao = IntArray(1); private val buf = IntArray(2); private val count = indices.size
    init {
        GLES30.glGenVertexArrays(1, vao, 0); GLES30.glBindVertexArray(vao[0]); GLES30.glGenBuffers(2, buf, 0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, buf[0]); GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, vertices.size * 4, floats(vertices), GLES30.GL_STATIC_DRAW)
        attribs.forEachIndexed { i, (n, off) -> GLES30.glEnableVertexAttribArray(i); GLES30.glVertexAttribPointer(i, n, GLES30.GL_FLOAT, false, stride, off) }
        GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, buf[1]); GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, indices.size * 4, ints(indices), GLES30.GL_STATIC_DRAW)
        GLES30.glBindVertexArray(0)
    }
    fun draw() { GLES30.glBindVertexArray(vao[0]); GLES30.glDrawElements(GLES30.GL_TRIANGLES, count, GLES30.GL_UNSIGNED_INT, 0) }
    fun release() { GLES30.glDeleteVertexArrays(1, vao, 0); GLES30.glDeleteBuffers(2, buf, 0) }
}

/** [x y u v] grid over the unit square: the sheet of paper the page shaders bend */
class GridMesh(nu: Int, nv: Int) : GlMesh(grid(nu, nv), gridIndex(nu, nv), 16, listOf(2 to 0, 2 to 8)) {
    companion object {
        private fun grid(nu: Int, nv: Int): FloatArray { val v = FloatArray((nu + 1) * (nv + 1) * 4); var k = 0; for (j in 0..nv) for (i in 0..nu) { val x = i.toFloat() / nu; val y = j.toFloat() / nv; v[k++] = x; v[k++] = y; v[k++] = x; v[k++] = y }; return v }
        private fun gridIndex(nu: Int, nv: Int): IntArray { val stride = nu + 1; val idx = IntArray(nu * nv * 6); var k = 0
            for (r in 0 until nv) for (c in 0 until nu) { val tl = r * stride + c; val tr = tl + 1; val bl = tl + stride; val br = bl + 1; idx[k++] = tl; idx[k++] = bl; idx[k++] = tr; idx[k++] = tr; idx[k++] = bl; idx[k++] = br }; return idx }
    }
}
class StackGl(m: StackMesh) : GlMesh(weave(m), m.indices, 48, listOf(3 to 0, 3 to 12, 2 to 24, 4 to 32)) {
    companion object {
        /** the 8 numbers of a point and the 4 that let it follow the thickness, side by side */
        private fun weave(m: StackMesh): FloatArray { val n = m.vertices.size / 8; val o = FloatArray(n * 12); for (i in 0 until n) { m.vertices.copyInto(o, i * 12, i * 8, i * 8 + 8); m.grow.copyInto(o, i * 12 + 8, i * 4, i * 4 + 4) }; return o }
    }
}

object GlTex {
    private var maxAniso = -1f
    /** uploads a page picture (first row = top of the page), with mipmaps so the page stays calm while it bends */
    fun fromBitmap(b: Bitmap): Int {
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, b, 0); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR); GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE); GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        if (maxAniso < 0) { maxAniso = 0f; if ((GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: "").contains("GL_EXT_texture_filter_anisotropic")) { val f = FloatArray(1); GLES30.glGetFloatv(0x84FF, f, 0); maxAniso = f[0] } }
        if (maxAniso > 1f) GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D, 0x84FE, minOf(8f, maxAniso))
        return t[0]
    }
    fun solid(r: Int, g: Int, b: Int): Int {
        val t = IntArray(1); GLES30.glGenTextures(1, t, 0); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        val px = ByteBuffer.allocateDirect(4).put(byteArrayOf(r.toByte(), g.toByte(), b.toByte(), 255.toByte())); px.position(0)
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA, 1, 1, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, px)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR); GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        return t[0]
    }
    fun bind(tex: Int, unit: Int = 0) { GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unit); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex) }
    fun delete(tex: Int) { GLES30.glDeleteTextures(1, intArrayOf(tex), 0) }
}
