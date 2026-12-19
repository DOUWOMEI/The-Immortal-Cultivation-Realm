#pragma once
#include "CoreMinimal.h"

#include "Engine/DataTable.h"
#include "XiuXianItemRow.generated.h"
// Source/XiuXian/Data/XiuXianItemRow.h
USTRUCT(BlueprintType)
struct XIUXIAN_API FItemRow : public FTableRowBase
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadOnly) FText DisplayName;            // Display name (String Table)
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 Rarity = 1;              // 1 white 2 green 3 blue 4 purple 5 orange 6 red
    UPROPERTY(EditAnywhere, BlueprintReadOnly) TSoftObjectPtr<UTexture2D> Icon;
    UPROPERTY(EditAnywhere, BlueprintReadOnly) int32 EffectValue = 50;
};
