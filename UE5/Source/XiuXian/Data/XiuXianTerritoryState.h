#pragma once
#include "CoreMinimal.h"

#include "Subsystems/WorldSubsystem.h"
#include "XiuXianTerritoryState.generated.h"
// Source/XiuXian/Data/XiuXianTerritoryState.h — runtime state persisted in the save game
USTRUCT(BlueprintType)
struct XIUXIAN_API FTerritoryState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FText DisplayName;     // Chinese (String Table, Iron Rule)
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Owner;           // owning faction
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Type;            // spirit vein / mineral vein / city / Secret Realm...
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Control = 50.f;  // control level 0-100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float LocalSupport = 50.f; // territorial identification 0-100
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Garrison = 10;   // garrison

    float Unrest() const
    {
        // low identification + small garrison -> unrest
        return 100.f - LocalSupport - Garrison * 0.5f;
    }
};
