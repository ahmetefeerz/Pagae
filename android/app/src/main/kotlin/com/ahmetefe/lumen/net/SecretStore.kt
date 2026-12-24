package com.ahmetefe.lumen.net

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The session of the member's account: the refresh token, encrypted with a key that is made in the phone's key store and cannot
 * leave it. A password never comes here. If the key is gone (a restored phone, a cleared key store) the value reads as absent
 * and the member signs in again.
 */
class SecretStore(ctx: Context, private val cipher: Box = KeystoreBox) {
    interface Box { fun seal(plain: ByteArray): ByteArray; fun open(sealed: ByteArray): ByteArray }
    private val prefs = ctx.applicationContext.getSharedPreferences("pagae_account", Context.MODE_PRIVATE)

    fun get(name: String): String {
        if (name !in NAMES) return ""
        val s = prefs.getString(name, null) ?: return ""
        return try { String(cipher.open(Base64.decode(s, Base64.NO_WRAP)), Charsets.UTF_8) } catch (_: Exception) { prefs.edit().remove(name).commit(); "" }
    }
    /** false when it could not be kept; an empty value removes it */
    fun set(name: String, value: String): Boolean {
        if (name !in NAMES || value.length > 8000) return false
        if (value.isEmpty()) return prefs.edit().remove(name).commit()
        return try { prefs.edit().putString(name, Base64.encodeToString(cipher.seal(value.toByteArray()), Base64.NO_WRAP)).commit() } catch (_: Exception) { false }
    }

    object KeystoreBox : Box {
        private const val ALIAS = "pagae.account"
        private fun key(): SecretKey {
            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
            }.generateKey()
        }
        override fun seal(plain: ByteArray): ByteArray { val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key()); return c.iv + c.doFinal(plain) }
        override fun open(sealed: ByteArray): ByteArray { val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, sealed, 0, 12)); return c.doFinal(sealed, 12, sealed.size - 12) }
    }
    companion object { val NAMES = setOf("session") }
}
