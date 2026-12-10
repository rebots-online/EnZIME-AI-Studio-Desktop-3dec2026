package mba.robin.enzime

import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    // The store's paywall launcher has to be registered before the activity starts.
    RevenueCatPlugin.attach(this)
    super.onCreate(savedInstanceState)
  }
}
