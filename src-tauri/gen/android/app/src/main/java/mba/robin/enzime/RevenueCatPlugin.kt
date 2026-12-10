// RevenueCatPlugin — Google Play purchases through the RevenueCat SDK.
//
// Registered from Rust by store::init() (plugin name "store") through Tauri's
// mobile plugin boundary. Commands:
//
//   configure      → start the SDK once with the public Play key and the
//                    person's app user id.
//   status         → what this person is entitled to right now.
//   offerings      → the packages of one offering with the store's own
//                    formatted prices.
//   purchase       → Google Play's purchase sheet for one package.
//   restore        → ask Play what this account already owns.
//   identify       → switch to another app user id.
//   presentPaywall → the paywall designed in the RevenueCat dashboard, full
//                    screen, for one offering. Resolves when it closes.
//
// Every command resolves or rejects its Invoke. A rejection is one line that
// starts with a code: store_not_configured, store_busy, store_cancelled,
// store_offline, store_unavailable or store_failed.
//
// The paywall launcher has to be registered while the activity is being
// created, so MainActivity calls RevenueCatPlugin.attach(this) in onCreate.

package mba.robin.enzime

import android.app.Activity
import androidx.activity.ComponentActivity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.revenuecat.purchases.CustomerInfo
import com.revenuecat.purchases.Offering
import com.revenuecat.purchases.Offerings
import com.revenuecat.purchases.Package
import com.revenuecat.purchases.PurchaseParams
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesConfiguration
import com.revenuecat.purchases.PurchasesError
import com.revenuecat.purchases.interfaces.LogInCallback
import com.revenuecat.purchases.interfaces.PurchaseCallback
import com.revenuecat.purchases.interfaces.ReceiveCustomerInfoCallback
import com.revenuecat.purchases.interfaces.ReceiveOfferingsCallback
import com.revenuecat.purchases.models.StoreTransaction
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallActivityLauncher
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallResult
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallResultHandler

@InvokeArg
class ConfigureArgs {
    var apiKey: String = ""
    var appUserId: String? = null
}

@InvokeArg
class OfferingArgs {
    var offeringId: String? = null
}

@InvokeArg
class PurchaseArgs {
    var offeringId: String? = null
    var packageId: String = ""
}

@InvokeArg
class IdentifyArgs {
    var appUserId: String = ""
}

@TauriPlugin
class RevenueCatPlugin(private val activity: Activity) : Plugin(activity) {

    companion object {
        private var launcher: PaywallActivityLauncher? = null
        private var pendingPaywall: Invoke? = null

        /** Call from MainActivity.onCreate, before the activity starts. */
        fun attach(activity: ComponentActivity) {
            launcher = PaywallActivityLauncher(
                activity,
                object : PaywallResultHandler {
                    override fun onActivityResult(result: PaywallResult) {
                        val invoke = pendingPaywall ?: return
                        pendingPaywall = null
                        val out = JSObject()
                        when (result) {
                            is PaywallResult.Purchased -> {
                                out.put("result", "purchased")
                                out.put("customer", customerJson(result.customerInfo))
                            }
                            is PaywallResult.Restored -> {
                                out.put("result", "restored")
                                out.put("customer", customerJson(result.customerInfo))
                            }
                            is PaywallResult.Cancelled -> out.put("result", "cancelled")
                            is PaywallResult.Error -> {
                                invoke.reject(failure(result.error))
                                return
                            }
                        }
                        invoke.resolve(out)
                    }
                }
            )
        }

        private fun customerJson(info: CustomerInfo): JSObject {
            val entitlements = JSArray()
            for (entitlement in info.entitlements.active.values) {
                val item = JSObject()
                item.put("identifier", entitlement.identifier)
                item.put("productIdentifier", entitlement.productIdentifier)
                item.put("willRenew", entitlement.willRenew)
                item.put("isSandbox", entitlement.isSandbox)
                item.put("store", entitlement.store.name)
                val expires = entitlement.expirationDate
                if (expires != null) item.put("expiresAtMs", expires.time)
                entitlements.put(item)
            }
            val out = JSObject()
            out.put("appUserId", info.originalAppUserId)
            out.put("entitlements", entitlements)
            val manage = info.managementURL
            if (manage != null) out.put("managementUrl", manage.toString())
            return out
        }

        private fun failure(error: PurchasesError): String {
            // Matched by name, so a code this SDK version does not have is simply never met.
            val code = when (error.code.name) {
                "PurchaseCancelledError" -> "store_cancelled"
                "NetworkError", "OfflineConnectionError" -> "store_offline"
                "StoreProblemError", "PurchaseNotAllowedError",
                "ProductNotAvailableForPurchaseError" -> "store_unavailable"
                else -> "store_failed"
            }
            return "$code: ${error.message}"
        }
    }

    private fun ready(invoke: Invoke): Boolean {
        if (Purchases.isConfigured) return true
        invoke.reject("store_not_configured: the store has not been started in this build")
        return false
    }

    @Command
    fun configure(invoke: Invoke) {
        val args = invoke.parseArgs(ConfigureArgs::class.java)
        if (args.apiKey.isBlank()) {
            invoke.reject("store_not_configured: this build carries no Play key")
            return
        }
        if (!Purchases.isConfigured) {
            val builder = PurchasesConfiguration.Builder(activity.applicationContext, args.apiKey)
            val id = args.appUserId
            if (!id.isNullOrBlank()) builder.appUserID(id)
            Purchases.configure(builder.build())
        }
        val out = JSObject()
        out.put("appUserId", Purchases.sharedInstance.appUserID)
        invoke.resolve(out)
    }

    @Command
    fun status(invoke: Invoke) {
        if (!ready(invoke)) return
        Purchases.sharedInstance.getCustomerInfo(customerCallback(invoke))
    }

    @Command
    fun restore(invoke: Invoke) {
        if (!ready(invoke)) return
        Purchases.sharedInstance.restorePurchases(customerCallback(invoke))
    }

    @Command
    fun identify(invoke: Invoke) {
        if (!ready(invoke)) return
        val args = invoke.parseArgs(IdentifyArgs::class.java)
        if (args.appUserId.isBlank()) {
            invoke.reject("store_failed: appUserId is empty")
            return
        }
        Purchases.sharedInstance.logIn(args.appUserId, object : LogInCallback {
            override fun onReceived(customerInfo: CustomerInfo, created: Boolean) {
                invoke.resolve(customerJson(customerInfo))
            }

            override fun onError(error: PurchasesError) {
                invoke.reject(failure(error))
            }
        })
    }

    @Command
    fun offerings(invoke: Invoke) {
        if (!ready(invoke)) return
        val args = invoke.parseArgs(OfferingArgs::class.java)
        withOffering(invoke, args.offeringId) { offering ->
            val packages = JSArray()
            for (pkg in offering.availablePackages) packages.put(packageJson(pkg))
            val out = JSObject()
            out.put("offeringId", offering.identifier)
            out.put("packages", packages)
            invoke.resolve(out)
        }
    }

    @Command
    fun purchase(invoke: Invoke) {
        if (!ready(invoke)) return
        val args = invoke.parseArgs(PurchaseArgs::class.java)
        withOffering(invoke, args.offeringId) { offering ->
            val pkg = offering.availablePackages.firstOrNull { it.identifier == args.packageId }
            if (pkg == null) {
                invoke.reject("store_failed: no package '${args.packageId}' in offering '${offering.identifier}'")
                return@withOffering
            }
            activity.runOnUiThread {
                Purchases.sharedInstance.purchase(
                    PurchaseParams.Builder(activity, pkg).build(),
                    object : PurchaseCallback {
                        override fun onCompleted(storeTransaction: StoreTransaction, customerInfo: CustomerInfo) {
                            invoke.resolve(customerJson(customerInfo))
                        }

                        override fun onError(error: PurchasesError, userCancelled: Boolean) {
                            invoke.reject(if (userCancelled) "store_cancelled: closed without buying" else failure(error))
                        }
                    }
                )
            }
        }
    }

    @Command
    fun presentPaywall(invoke: Invoke) {
        if (!ready(invoke)) return
        val active = launcher
        if (active == null) {
            invoke.reject("store_failed: the paywall launcher was not attached in MainActivity.onCreate")
            return
        }
        if (pendingPaywall != null) {
            invoke.reject("store_busy: a paywall is already open")
            return
        }
        val args = invoke.parseArgs(OfferingArgs::class.java)
        withOffering(invoke, args.offeringId) { offering ->
            activity.runOnUiThread {
                pendingPaywall = invoke
                active.launch(offering)
            }
        }
    }

    private fun customerCallback(invoke: Invoke) = object : ReceiveCustomerInfoCallback {
        override fun onReceived(customerInfo: CustomerInfo) {
            invoke.resolve(customerJson(customerInfo))
        }

        override fun onError(error: PurchasesError) {
            invoke.reject(failure(error))
        }
    }

    private fun withOffering(invoke: Invoke, offeringId: String?, then: (Offering) -> Unit) {
        Purchases.sharedInstance.getOfferings(object : ReceiveOfferingsCallback {
            override fun onReceived(offerings: Offerings) {
                val offering = if (offeringId.isNullOrBlank()) offerings.current else offerings.getOffering(offeringId)
                if (offering == null) {
                    invoke.reject("store_unavailable: the store has no offering '${offeringId ?: "current"}'")
                    return
                }
                then(offering)
            }

            override fun onError(error: PurchasesError) {
                invoke.reject(failure(error))
            }
        })
    }

    private fun packageJson(pkg: Package): JSObject {
        val product = pkg.product
        val out = JSObject()
        out.put("identifier", pkg.identifier)
        out.put("productId", product.id)
        out.put("title", product.title)
        out.put("description", product.description)
        out.put("formattedPrice", product.price.formatted)
        out.put("priceMicros", product.price.amountMicros)
        out.put("currencyCode", product.price.currencyCode)
        val period = product.period
        if (period != null) out.put("periodIso", period.iso8601)
        return out
    }
}
