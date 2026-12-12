#include "ImageResource.h"

#include <Windows.h>

#include <wincodec.h>
#include <wrl/client.h>

#include <algorithm>
#include <cstdint>
#include <limits>
#include <new>
#include <utility>

namespace
{

using Microsoft::WRL::ComPtr;

class ComInitialization
{
public:

    ComInitialization()
    {
        const HRESULT result = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
        initialized_ = result == S_OK || result == S_FALSE;
        valid_ = SUCCEEDED(result) || result == RPC_E_CHANGED_MODE;
    }

    ~ComInitialization()
    {
        if (initialized_)
        {
            CoUninitialize();
        }
    }

    [[nodiscard]] bool valid() const noexcept
    {
        return valid_;
    }

private:

    bool initialized_ = false;
    bool valid_ = false;
};

}

namespace DesktopSceneEngine::Resources
{

MediaType ImageResource::type() const noexcept
{
    return MediaType::Image;
}

bool ImageResource::loadFromFile(const std::filesystem::path& path, unsigned maxEdge)
{
    pixels_.clear();
    width_ = 0;
    height_ = 0;
    channels_ = 0;
    rowStride_ = 0;

    const ComInitialization comInitialization{};
    if (!comInitialization.valid())
    {
        return false;
    }

    try
    {
        ComPtr<IWICImagingFactory> factory{};
        if (FAILED(CoCreateInstance(
            CLSID_WICImagingFactory,
            nullptr,
            CLSCTX_INPROC_SERVER,
            IID_PPV_ARGS(&factory))))
        {
            return false;
        }

        ComPtr<IWICBitmapDecoder> decoder{};
        if (FAILED(factory->CreateDecoderFromFilename(
            path.c_str(),
            nullptr,
            GENERIC_READ,
            WICDecodeMetadataCacheOnLoad,
            &decoder)))
        {
            return false;
        }

        ComPtr<IWICBitmapFrameDecode> frame{};
        if (FAILED(decoder->GetFrame(0, &frame)))
        {
            return false;
        }

        UINT sourceWidth = 0;
        UINT sourceHeight = 0;
        if (FAILED(frame->GetSize(&sourceWidth, &sourceHeight))
            || sourceWidth == 0
            || sourceHeight == 0
            || sourceWidth > static_cast<UINT>((std::numeric_limits<int>::max)())
            || sourceHeight > static_cast<UINT>((std::numeric_limits<int>::max)()))
        {
            return false;
        }

        constexpr UINT channels = 4;
        // The same source must be representable as engine RGBA, even when the
        // caller requests only a reduced copy for a filmstrip.
        if (static_cast<std::uint64_t>(sourceWidth) * sourceHeight * channels > (std::numeric_limits<UINT>::max)())
            return false;

        UINT width = sourceWidth, height = sourceHeight;
        IWICBitmapSource* pixels = frame.Get();
        ComPtr<IWICBitmapScaler> scaler;
        const auto longEdge = (std::max)(width, height);
        if (maxEdge && maxEdge < longEdge)
        {
            const auto fit = [longEdge, maxEdge](UINT dimension) {
                const auto rounded = (static_cast<std::uint64_t>(dimension) * maxEdge + longEdge / 2) / longEdge;
                return (std::max)(1u, static_cast<UINT>(rounded));
            };
            width = fit(width);
            height = fit(height);
            if (FAILED(factory->CreateBitmapScaler(&scaler))
                || FAILED(scaler->Initialize(pixels, width, height, WICBitmapInterpolationModeFant)))
                return false;
            pixels = scaler.Get();
        }

        ComPtr<IWICFormatConverter> converter{};
        if (FAILED(factory->CreateFormatConverter(&converter))
            || FAILED(converter->Initialize(
                pixels,
                GUID_WICPixelFormat32bppRGBA,
                WICBitmapDitherTypeNone,
                nullptr,
                0.0,
                WICBitmapPaletteTypeCustom)))
        {
            return false;
        }

        const UINT stride = width * channels;
        const UINT bufferSize = stride * height;
        std::vector<unsigned char> decodedPixels(bufferSize);
        if (FAILED(converter->CopyPixels(
            nullptr,
            stride,
            bufferSize,
            decodedPixels.data())))
        {
            return false;
        }

        pixels_ = std::move(decodedPixels);
        width_ = static_cast<int>(width);
        height_ = static_cast<int>(height);
        channels_ = static_cast<int>(channels);
        rowStride_ = stride;
        return true;
    }
    catch (const std::bad_alloc&)
    {
        pixels_.clear();
        width_ = 0;
        height_ = 0;
        channels_ = 0;
        rowStride_ = 0;
        return false;
    }
}

const unsigned char* ImageResource::data() const noexcept
{
    return pixels_.empty() ? nullptr : pixels_.data();
}

int ImageResource::width() const noexcept
{
    return width_;
}

int ImageResource::height() const noexcept
{
    return height_;
}

int ImageResource::channels() const noexcept
{
    return channels_;
}

std::size_t ImageResource::rowStride() const noexcept
{
    return rowStride_;
}

std::size_t ImageResource::byteSize() const noexcept
{
    return pixels_.size();
}

}
