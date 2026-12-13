package com.ahmetefe.lumen.ads

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONArray
import org.json.JSONObject

/**
 * "Buy Pagae a coffee" through Google Play: a few one-time, repeatable tips (consumable in-app products), paid with whatever the
 * reader has set up in Play. Google Play takes only amounts set up ahead in Play Console, so the reader picks one of
 * [IDS]; Play shows each in the reader's own currency. A tip gives nothing in the app, it is consumed at once so it can be
 * given again (and so Play never refunds it for not being acknowledged).
 */
object Tips {
    /** product ids to create in Play Console → Monetize → In-app products (prices are set there, e.g. 25, 50, 100, 250, 500 TL) */
    val IDS = listOf("pagae_tip_1", "pagae_tip_2", "pagae_tip_3", "pagae_tip_4", "pagae_tip_5")
    private const val TAG = "PagaeTips"
    private val main = Handler(Looper.getMainLooper())
    private var client: BillingClient? = null; private var ready = false
    private val products = LinkedHashMap<String, ProductDetails>()
    private var onDone: ((String) -> Unit)? = null

    private fun connect(c: Context, then: (Boolean) -> Unit) {
        val bc = client ?: BillingClient.newBuilder(c.applicationContext)
            .setListener { r, list -> handle(r, list) }
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build().also { client = it }
        if (ready) { then(true); return }
        try {
            bc.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(r: BillingResult) { ready = r.responseCode == BillingClient.BillingResponseCode.OK; main.post { then(ready); if (ready) leftovers() } }
                override fun onBillingServiceDisconnected() { ready = false }
            })
        } catch (e: Exception) { Log.w(TAG, "connect", e); then(false) }
    }

    /** the tips Play offers here, as JSON [{id, price}] in the order of [IDS] (empty: Play has none, or is not reachable) */
    fun list(c: Context, done: (String) -> Unit) = connect(c) { ok ->
        if (!ok) { done("[]"); return@connect }
        val p = QueryProductDetailsParams.newBuilder().setProductList(IDS.map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.INAPP).build() }).build()
        client?.queryProductDetailsAsync(p) { r, res ->
            val out = JSONArray()
            if (r.responseCode == BillingClient.BillingResponseCode.OK) {
                val got = res.productDetailsList.associateBy { it.productId }
                for (id in IDS) got[id]?.let { pd -> val price = pd.oneTimePurchaseOfferDetails?.formattedPrice ?: return@let; products[id] = pd; out.put(JSONObject().put("id", id).put("price", price)) }
            }
            main.post { done(out.toString()) }
        } ?: done("[]")
    }

    /** opens Play's payment sheet for tip [id]; [done] gets "thanks", "cancelled", "pending" or "failed" */
    fun buy(a: Activity, id: String, done: (String) -> Unit) {
        val pd = products[id] ?: run { done("failed"); return }
        onDone = done
        val r = client?.launchBillingFlow(a, BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd).build())).build())
        if (r == null || r.responseCode != BillingClient.BillingResponseCode.OK) { onDone = null; done("failed") }
    }

    private fun handle(r: BillingResult, list: List<Purchase>?) {
        val cb = onDone; onDone = null
        when (r.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                var pending = false
                for (p in list ?: emptyList()) { if (p.purchaseState == Purchase.PurchaseState.PURCHASED) consume(p) else if (p.purchaseState == Purchase.PurchaseState.PENDING) pending = true }
                main.post { cb?.invoke(if (pending) "pending" else "thanks") }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> main.post { cb?.invoke("cancelled") }
            else -> { Log.i(TAG, "purchase: ${r.responseCode} ${r.debugMessage}"); main.post { cb?.invoke("failed") } }
        }
    }
    /** a tip is used up at once: it can be given again, and Play does not refund it for being left unacknowledged */
    private fun consume(p: Purchase) { client?.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) { r, _ -> if (r.responseCode != BillingClient.BillingResponseCode.OK) Log.w(TAG, "consume: ${r.responseCode}") } }
    /** a tip paid while the app was closed (or that was pending) is consumed the next time */
    private fun leftovers() {
        client?.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r, list ->
            if (r.responseCode == BillingClient.BillingResponseCode.OK) for (p in list) if (p.purchaseState == Purchase.PurchaseState.PURCHASED && p.products.any { it in IDS }) consume(p)
        }
    }
    fun close() { try { client?.endConnection() } catch (_: Exception) { }; client = null; ready = false }
}
