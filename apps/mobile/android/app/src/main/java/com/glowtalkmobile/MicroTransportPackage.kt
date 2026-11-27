package com.glowtalkmobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.ViewManager
import java.io.IOException
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.Callback
import okhttp3.CookieJar
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

class MicroTransportPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(MicroTransportModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}

private class MicroTransportModule(context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private val origin = BuildConfig.MICRO_ORIGIN.toHttpUrlOrNull()
  private val client = OkHttpClient.Builder()
    .cookieJar(CookieJar.NO_COOKIES)
    .followRedirects(false)
    .followSslRedirects(false)
    .retryOnConnectionFailure(false)
    .callTimeout(10, TimeUnit.SECONDS)
    .build()

  override fun getName() = "GlowTalkMicroTransport"
  override fun getConstants(): Map<String, Any> = mapOf("origin" to BuildConfig.MICRO_ORIGIN)

  @ReactMethod
  fun request(url: String, method: String, headers: ReadableMap, body: String?, promise: Promise) {
    val target = url.toHttpUrlOrNull()
    if (origin == null || target == null || !target.isHttps ||
      target.host != origin.host || target.port != origin.port ||
      target.username.isNotEmpty() || target.password.isNotEmpty() ||
      (method != "GET" && method != "POST") || (method == "POST") != (body != null)
    ) {
      promise.reject("MICRO_REQUEST", "Invalid Micro request")
      return
    }

    val builder = Request.Builder()
      .url(target)
      .header("Accept", "application/json")
      .method(method, body?.toRequestBody("application/json".toMediaType()))
    if (headers.hasKey("Authorization")) {
      headers.getString("Authorization")?.let { builder.header("Authorization", it) }
    }
    client.newCall(builder.build()).enqueue(object : Callback {
      override fun onFailure(call: Call, error: IOException) {
        promise.reject("MICRO_NETWORK", "Micro request failed")
      }

      override fun onResponse(call: Call, response: Response) {
        response.use {
          try {
            val source = it.body?.source()
            val limit = 1024L * 1024L
            if (source?.request(limit + 1) == true) {
              promise.reject("MICRO_RESPONSE", "Micro response exceeded the byte limit")
              return
            }
            val result = Arguments.createMap().apply {
              putInt("status", it.code)
              putString("body", source?.readUtf8() ?: "")
            }
            promise.resolve(result)
          } catch (error: IOException) {
            promise.reject("MICRO_NETWORK", "Micro response failed")
          }
        }
      }
    })
  }
}
