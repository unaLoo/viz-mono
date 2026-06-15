import os
from pathlib import Path
import struct
from osgeo import osr
import json
from write_description import write_description

def parseLineList(lineList, hours):
    sourceX = lineList[0]
    sourceY = lineList[1]

    uvs = [(lineList[2 + i * 2 + 0], lineList[2 + i * 2 + 1]) for i in range(hours)]

    return sourceX, sourceY, uvs


class Station:
    def __init__(self, sourceX, sourceY, uvs):
        self.sourceCoord = (sourceX, sourceY)
        self.uvs = uvs
        self.targetCoord = (0, 0)


def setupTransform(sourceEPSG, targetEPSG):
    source = osr.SpatialReference()
    target = osr.SpatialReference()

    source.ImportFromEPSG(sourceEPSG)
    target.ImportFromEPSG(targetEPSG)

    return osr.CoordinateTransformation(source, target)


def batchConvertCoords(coords, transform: osr.CoordinateTransformation):
    tranformedCoords = transform.TransformPoints(coords)

    return [(coord[1], coord[0]) for coord in tranformedCoords]


def og():
    sourceEPSG = 2437
    targetEPSG = 4326
    extent = [180.0, 85.05, -180.0, -85.05]
    transform = setupTransform(sourceEPSG, targetEPSG)

    ####################################

    projects = [
        '97风暴潮',
        '100年一遇流量',
        '300年一遇流量',
        '澄通河段20年一遇流场',
        '澄通河段枯季流场',
        '澄通河段洪季流场',
    ]

    projectName = projects[5]

    vx = 'Vx'
    vy = 'Vy'
    hours = 26
    stationResourceXDir = '../resource/夏data/' + projectName + vx + '.txt'
    stationResourceYDir = '../resource/夏data/' + projectName + vy + '.txt'

    with open(stationResourceXDir, 'r') as file:
        xLines = file.readlines()
    with open(stationResourceYDir, 'r') as file:
        yLines = file.readlines()

    # head = xLines[0].strip().split('\t')
    # hours = int((len(head) - 2) / 2)
    stationLines = []
    stationXLines = [line.strip().split(' ') for line in xLines[1:]]
    stationYLines = [line.strip().split(' ') for line in yLines[1:]]
    for i in range(len(stationXLines) - 1):
        stationI = []
        xDataList = [float(dataStr) for dataStr in stationXLines[i]]
        yDataList = [float(dataStr) for dataStr in stationYLines[i]]

        # Add source coords
        stationI.append(xDataList[0])  # Source X
        stationI.append(xDataList[1])  # Source Y

        # Add uv
        for j in range(hours):
            stationI.append(xDataList[2 + j])
            stationI.append(yDataList[2 + j])

        stationLines.append(stationI)

    coords = []
    stations = []
    for stationLine in stationLines:
        x, y, uvs = parseLineList(stationLine, hours)
        station = Station(x, y, uvs)
        stations.append(station)

        #### NOTE!!!!!!
        coords.append((station.sourceCoord[1], station.sourceCoord[0]))
    ####################################

    coords = batchConvertCoords(coords, transform)
    for i in range(len(coords)):
        coord = coords[i]
        stations[i].targetCoord = coord
        extent[0] = coord[0] if coord[0] < extent[0] else extent[0]
        extent[1] = coord[1] if coord[1] < extent[1] else extent[1]
        extent[2] = coord[0] if coord[0] > extent[2] else extent[2]
        extent[3] = coord[1] if coord[1] > extent[3] else extent[3]

    checkout = stations[1]

    # Make binary resource files
    outputDir = '../resource/夏out/' + projectName + '/'
    stationFile = f"station.bin"
    with open(outputDir + stationFile, 'wb') as bin_file:
        for station in stations:
            position = struct.pack('ff', station.targetCoord[0], station.targetCoord[1])
            bin_file.write(position)
    for i in range(hours):
        fileName = f"uv_{i}.bin"
        with open(outputDir + fileName, 'wb') as uv_bin_file:
            for station in stations:
                uv = struct.pack("ff", station.uvs[i][0], station.uvs[i][1])
                uv_bin_file.write(uv)

    print(extent)
    # print(stations[2].targetCoord, stations[2].uvs)

    # for i in range(hours):
    #     outputJson = { 'stations': [] }
    #     for station in stations:
    #         stationData = {
    #             "lon": station.targetCoord[0],
    #             "lat": station.targetCoord[1],
    #             "u": station.uvs[i * 2],
    #             "v": station.uvs[i * 2 + 1]
    #         }
    #         outputJson['stations'].append(stationData)

    #     jsonFileName = f"json/station_{i}.json"
    #     with open(outputDir + jsonFileName, 'w') as jsonFile:
    #         json.dump(outputJson, jsonFile, indent=4)


if __name__ == '__main__':
    sourceEPSG = 2437
    targetEPSG = 4326
    extent = [180.0, 85.05, -180.0, -85.05]
    transform = setupTransform(sourceEPSG, targetEPSG)

    vx = 'Vx'
    vy = 'Vy'
    hours = 6
    stationResource = './output/0.txt'

    # get stations xy
    stationF = open(stationResource, 'r')
    linenums = int(stationF.readline())
    propline = stationF.readline()
    lineIdx = 0
    stationCoords = []
    stations = []
    while (lineIdx < linenums):
        line = stationF.readline().split()
        x = float(line[0])
        y = float(line[1])
        stationCoords.append([y, x])
        stat = Station(x, y, [])
        stations.append(stat)
        lineIdx = lineIdx + 1

    stationF.close()

    stationCoords = batchConvertCoords(stationCoords, transform)
    for i in range(len(stationCoords)):
        coord = stationCoords[i]
        stations[i].targetCoord = coord

        extent[0] = coord[0] if coord[0] < extent[0] else extent[0]
        extent[1] = coord[1] if coord[1] < extent[1] else extent[1]
        extent[2] = coord[0] if coord[0] > extent[2] else extent[2]
        extent[3] = coord[1] if coord[1] > extent[3] else extent[3]

    # read each time step and write Station Object

    fileIdx = 0
    while (fileIdx < 6):
        filename = f'./output/{fileIdx}.txt'

        f = open(filename, 'r')
        lineNums = int(f.readline())
        propline = f.readline()
        lineIdx = 0

        while (lineIdx < lineNums):
            line = f.readline().split()
            uv = (float(line[2]), float(line[3]))
            stations[lineIdx].uvs.append(uv)
            lineIdx = lineIdx + 1

        f.close()
        fileIdx = fileIdx + 1

    # make binary resource files
    outputDir = './output/bin/'
    os.makedirs(outputDir, exist_ok=True)
    stationFile = f"station.bin"
    with open(outputDir + stationFile, 'wb') as bin_file:
        for station in stations:
            position = struct.pack('ff', station.targetCoord[0], station.targetCoord[1])
            bin_file.write(position)
    for i in range(hours):
        fileName = f"uv_{i}.bin"
        with open(outputDir + fileName, 'wb') as uv_bin_file:
            for station in stations:
                uv = struct.pack("ff", station.uvs[i][0], station.uvs[i][1])
                uv_bin_file.write(uv)


    write_description(Path(outputDir), [f"uv_{i}.bin" for i in range(hours)], stationFile)
    print("finished:", extent)