package com.ahmetefe.lumen

import android.util.Log
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import java.io.File

/**
 * A readable copy of a PDF the platform renderer refuses but PdfBox can read (pdf.js in the web app opens these too): files
 * encrypted with an owner password only (anyone may read them), a broken or missing cross-reference table, junk before the
 * "%PDF-" header or after the end. Used for the copy the web app hands to the native screens; the library's file is untouched.
 */
object PdfRepair {
    enum class Result { OK, PASSWORD, FAILED }
    /** writes the readable copy of [src] to [out]; PASSWORD when the file needs one to be read at all */
    fun repairTo(src: File, out: File): Result {
        val tmp = File(out.path + ".part")
        if ((out.parentFile ?: return Result.FAILED).usableSpace < src.length() * 2 + 32L * 1048576) return Result.FAILED
        return try {
            PDDocument.load(src, "", MemoryUsageSetting.setupTempFileOnly()).use { doc ->
                if (doc.numberOfPages <= 0) return Result.FAILED
                if (doc.isEncrypted) doc.isAllSecurityToBeRemoved = true
                doc.save(tmp)
            }
            if (tmp.renameTo(out)) Result.OK else Result.FAILED
        } catch (e: InvalidPasswordException) { Result.PASSWORD }
        catch (e: Throwable) { Log.w("Pagae", "PDF repair failed: ${e.javaClass.simpleName}"); Result.FAILED }
        finally { tmp.delete() }
    }
}
