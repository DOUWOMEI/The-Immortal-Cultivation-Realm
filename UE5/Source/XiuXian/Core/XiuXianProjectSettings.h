#pragma once
#include "CoreMinimal.h"

#include "Engine/DeveloperSettings.h"
#include "XiuXianProjectSettings.generated.h"
// Source/XiuXian/Core/XiuXianProjectSettings.h
UCLASS(Config = XiuXian, DefaultConfig, meta = (DisplayName = "XiuXian Project Settings"))
class XIUXIAN_API UXiuXianProjectSettings : public UDeveloperSettings
{
    GENERATED_BODY()
public:
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Save")    FString DefaultSaveSlot = TEXT("XiuXian_Slot1");
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Save")    FString AutoSaveSlot = TEXT("XiuXian_Auto");
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Save")    int32   MaxSaveSlots = 6;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Save")    bool    bAllowAutoSave = true;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Save")    float   AutoSaveIntervalMinutes = 5.f;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Combat")  float   HitstopTimeDilation = 0.0001f;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Combat")  float   SlowMotionTimeDilation = 0.25f;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Scene")   float   DefaultFadeOutSeconds = 0.3f;
    UPROPERTY(Config, EditAnywhere, BlueprintReadOnly, Category = "Scene")   float   DefaultFadeInSeconds = 0.3f;

    static const UXiuXianProjectSettings* Get() { return GetDefault<UXiuXianProjectSettings>(); }
};
